import { Person } from '../models/Person.js';
import { Transaction } from '../models/Transaction.js';
import { Group } from '../models/Group.js';

/**
 * Net balance sign convention:
 *   - netBalance > 0 : creditor (this person gets money back)
 *   - netBalance < 0 : debtor (this person owes money)
 *
 * Explicit transaction type handling:
 *   1) "expense":
 *      - paidBy funded the expense -> balance increases by +tx.amount.
 *      - each owedBy entry owes their share -> balance decreases by -entry.amount.
 *   2) "settlement":
 *      - paidBy is the debtor repaying owedBy[0].personId (the creditor/payee).
 *      - Repayment reduces the payer's debt (negative balance moves toward 0 -> +tx.amount)
 *        and reduces the payee's credit (positive balance moves toward 0 -> -entry.amount).
 */
export async function computeGroupBalances(userId, groupId) {
  const userIdStr = userId.toString();

  const [people, transactions] = await Promise.all([
    Person.find({ groupId }).sort({ isSelf: -1, _id: 1 }).lean(),
    Transaction.find({ groupId }).select('type amount paidBy owedBy').lean(),
  ]);

  const netMap = new Map();
  for (const person of people) {
    netMap.set(person._id.toString(), 0);
  }

  for (const tx of transactions) {
    const payerId = tx.paidBy?.toString();

    if (tx.type === 'expense') {
      if (payerId && netMap.has(payerId)) {
        netMap.set(payerId, netMap.get(payerId) + tx.amount);
      }
      if (Array.isArray(tx.owedBy)) {
        for (const item of tx.owedBy) {
          const debtorId = item.personId?.toString();
          if (debtorId && netMap.has(debtorId)) {
            netMap.set(debtorId, netMap.get(debtorId) - item.amount);
          }
        }
      }
    } else if (tx.type === 'settlement') {
      if (payerId && netMap.has(payerId)) {
        // Payer's debt decreases (balance increases toward 0)
        netMap.set(payerId, netMap.get(payerId) + tx.amount);
      }
      const payeeEntry = Array.isArray(tx.owedBy) ? tx.owedBy[0] : null;
      const payeeId = payeeEntry?.personId?.toString();
      const settledAmount = payeeEntry ? payeeEntry.amount : tx.amount;
      if (payeeId && netMap.has(payeeId)) {
        // Payee's credit decreases (balance decreases toward 0)
        netMap.set(payeeId, netMap.get(payeeId) - settledAmount);
      }
    }
  }

  const balances = people.map((person) => {
    const personId = person._id.toString();
    const isSelf =
      person.userId?.toString() === userIdStr ||
      Boolean(person.isSelf && person.ownerId?.toString() === userIdStr);
    return {
      personId,
      name: person.name,
      isSelf,
      netBalance: netMap.get(personId) ?? 0,
    };
  });

  // Sort so "You" appears first
  balances.sort((a, b) => Number(b.isSelf) - Number(a.isSelf));

  // Greedy debt simplification: match largest creditor <-> largest debtor
  const creditors = balances
    .filter((b) => b.netBalance > 0)
    .map((b) => ({ personId: b.personId, amount: b.netBalance }));
  const debtors = balances
    .filter((b) => b.netBalance < 0)
    .map((b) => ({ personId: b.personId, amount: -b.netBalance }));

  const simplifiedDebts = [];
  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.amount - a.amount);
    debtors.sort((a, b) => b.amount - a.amount);

    const largestCreditor = creditors[0];
    const largestDebtor = debtors[0];
    const transfer = Math.min(largestCreditor.amount, largestDebtor.amount);

    if (transfer <= 0) break;

    simplifiedDebts.push({
      fromPersonId: largestDebtor.personId,
      toPersonId: largestCreditor.personId,
      amount: transfer,
    });

    largestCreditor.amount -= transfer;
    largestDebtor.amount -= transfer;

    if (largestCreditor.amount === 0) creditors.shift();
    if (largestDebtor.amount === 0) debtors.shift();
  }

  const selfEntry = balances.find((b) => b.isSelf);
  const selfId = selfEntry?.personId ?? null;
  const debtsOwedToMe = selfId
    ? simplifiedDebts.filter((d) => d.toPersonId === selfId)
    : [];

  return {
    balances,
    simplifiedDebts,
    owedToMe: {
      total: debtsOwedToMe.reduce((sum, d) => sum + d.amount, 0),
      peopleCount: debtsOwedToMe.length,
    },
  };
}

export async function computeOwedToMeAcrossGroups(userId) {
  const groups = await Group.find({ members: userId }).select('_id').lean();
  let total = 0;
  let peopleCount = 0;

  for (const group of groups) {
    const summary = await computeGroupBalances(userId, group._id);
    total += summary.owedToMe.total;
    peopleCount += summary.owedToMe.peopleCount;
  }

  return { total, peopleCount };
}
