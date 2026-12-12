import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  createGroup,
  createPerson,
  deletePerson,
  deleteSettlement,
  fetchGroupBalances,
  fetchGroupEntries,
  fetchGroups,
  fetchPeople,
  inviteToGroup,
  updatePerson,
  type GroupEntry,
  type GroupItem,
  type PersonBalance,
  type PersonItem,
  type SimplifiedDebt,
} from '../api/groups';
import { createGroupSocket } from '../api/socket';
import { ApiError } from '../api/client';
import { formatMoney } from '../utils/money';
import { formatShortDate } from '../utils/dates';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { BottomNav } from '../components/BottomNav';
import { AddGroupExpenseSheet } from '../components/AddGroupExpenseSheet';
import { SettleUpSheet } from '../components/SettleUpSheet';

export function GroupsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const currency = user?.currencySymbol ?? '₹';

  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string>(
    () => searchParams.get('groupId')?.trim() || ''
  );

  const [people, setPeople] = useState<PersonItem[]>([]);
  const [balances, setBalances] = useState<PersonBalance[]>([]);
  const [simplifiedDebts, setSimplifiedDebts] = useState<SimplifiedDebt[]>([]);
  const [entries, setEntries] = useState<GroupEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add person inline toggle
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');
  const [isAddingPerson, setIsAddingPerson] = useState(false);

  // Invite friend modal/panel
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);

  // Create new group inline toggle
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');

  // Person detail drawer
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [personActionError, setPersonActionError] = useState<string | null>(null);

  // Group expense sheet
  const [isGroupSheetOpen, setIsGroupSheetOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<GroupEntry | null>(null);

  // Settle up sheet
  const [settleConfig, setSettleConfig] = useState<{
    isOpen: boolean;
    fromId: string;
    toId: string;
    amount: number;
  }>({ isOpen: false, fromId: '', toId: '', amount: 0 });

  const loadGroupDetails = useCallback(async (groupId: string) => {
    setError(null);
    try {
      const [peopleRes, balancesRes, entriesRes] = await Promise.all([
        fetchPeople(groupId),
        fetchGroupBalances(groupId),
        fetchGroupEntries({ groupId }),
      ]);
      setPeople(peopleRes.people);
      setBalances(balancesRes.balances);
      setSimplifiedDebts(balancesRes.simplifiedDebts);
      setEntries(entriesRes.entries);
    } catch {
      setError('Could not load group data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load user's groups on mount
  useEffect(() => {
    let active = true;
    fetchGroups()
      .then((res) => {
        if (!active) return;
        setGroups(res.groups);
        const requested = searchParams.get('groupId')?.trim();
        const matched = res.groups.find((g) => g.id === requested);
        const nextId = matched?.id || res.groups[0]?.id || '';
        setActiveGroupId(nextId);
      })
      .catch(() => {
        if (!active) return;
        setError('Could not load groups.');
        setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [searchParams]);

  // Load details & connect Socket.io room for activeGroupId
  useEffect(() => {
    if (!activeGroupId) return;
    setIsLoading(true);
    void loadGroupDetails(activeGroupId);

    const socket = createGroupSocket();
    if (!socket) return;

    const handleConnect = () => {
      socket.emit('join-group', activeGroupId);
    };

    const handleGroupUpdated = (payload: { groupId?: string }) => {
      if (!payload?.groupId || payload.groupId === activeGroupId) {
        void loadGroupDetails(activeGroupId);
      }
    };

    socket.on('connect', handleConnect);
    socket.on('group-updated', handleGroupUpdated);
    if (socket.connected) {
      handleConnect();
    }

    return () => {
      socket.emit('leave-group', activeGroupId);
      socket.off('connect', handleConnect);
      socket.off('group-updated', handleGroupUpdated);
      socket.disconnect();
    };
  }, [activeGroupId, loadGroupDetails]);

  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? null;
  const selfPersonId = activeGroup?.myPersonId ?? user?.selfPersonId ?? null;

  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const nameOf = (id: string) => {
    const p = peopleMap.get(id);
    if (!p) return 'Unknown';
    return p.isSelf ? `${p.name} (You)` : p.name;
  };

  async function handleAddPerson(e: FormEvent) {
    e.preventDefault();
    const trimmed = newPersonName.trim();
    if (!trimmed || !activeGroupId) return;
    setError(null);
    setIsAddingPerson(true);
    try {
      await createPerson(trimmed, activeGroupId);
      setNewPersonName('');
      setShowAddPerson(false);
      await loadGroupDetails(activeGroupId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add person.');
    } finally {
      setIsAddingPerson(false);
    }
  }

  async function handleSendInvite(e: FormEvent) {
    e.preventDefault();
    if (!activeGroupId || !inviteEmail.trim()) return;
    setError(null);
    setInviteMsg(null);
    setIsInviting(true);
    try {
      const res = await inviteToGroup(activeGroupId, inviteEmail.trim());
      setInviteMsg(res.message);
      setInviteEmail('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send invite.');
    } finally {
      setIsInviting(false);
    }
  }

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    setError(null);
    try {
      const { group } = await createGroup(trimmed);
      setGroups((prev) => [...prev, group]);
      setActiveGroupId(group.id);
      setSearchParams({ groupId: group.id });
      setNewGroupName('');
      setShowNewGroup(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create group.');
    }
  }

  async function handleRenamePerson(e: FormEvent) {
    e.preventDefault();
    if (!selectedPersonId || !activeGroupId) return;
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    setPersonActionError(null);
    try {
      await updatePerson(selectedPersonId, trimmed);
      await loadGroupDetails(activeGroupId);
    } catch (err) {
      setPersonActionError(err instanceof ApiError ? err.message : 'Rename failed.');
    }
  }

  async function handleDeletePerson(personId: string) {
    if (!activeGroupId) return;
    setPersonActionError(null);
    try {
      await deletePerson(personId);
      setSelectedPersonId(null);
      await loadGroupDetails(activeGroupId);
    } catch (err) {
      setPersonActionError(
        err instanceof ApiError ? err.message : 'Could not delete person.'
      );
    }
  }

  async function handleDeleteSettlement(settlementId: string) {
    if (!activeGroupId) return;
    setError(null);
    try {
      await deleteSettlement(settlementId);
      await loadGroupDetails(activeGroupId);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not delete settlement.'
      );
    }
  }

  function openSettleForPerson(personBalance: PersonBalance) {
    const fallbackOther =
      people.find((p) => p.id !== personBalance.personId)?.id || '';
    const selfOrOther =
      selfPersonId && selfPersonId !== personBalance.personId
        ? selfPersonId
        : fallbackOther;

    const fromId =
      personBalance.netBalance <= 0 ? personBalance.personId : selfOrOther;
    const toId =
      personBalance.netBalance <= 0 ? selfOrOther : personBalance.personId;

    setSettleConfig({
      isOpen: true,
      fromId,
      toId,
      amount: Math.abs(personBalance.netBalance),
    });
  }

  const selectedBalance = selectedPersonId
    ? balances.find((b) => b.personId === selectedPersonId) ?? null
    : null;

  const selectedPersonEntries = selectedPersonId
    ? entries.filter(
        (entry) =>
          entry.paidBy === selectedPersonId ||
          entry.owedBy.some((o) => o.personId === selectedPersonId)
      )
    : [];

  return (
    <div className="min-h-dvh bg-[#0F1115] pb-36">
      <main className="mx-auto w-full max-w-md space-y-4 px-5 pt-6">
        <header className="flex items-start justify-between gap-2">
          <div>
            <p className="micro-label">
              {activeGroup ? `${activeGroup.memberCount} member(s)` : 'Shared Expenses'}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">
              {activeGroup?.name || 'Groups'}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowInvitePanel((v) => !v);
                setShowAddPerson(false);
                setShowNewGroup(false);
                setInviteMsg(null);
              }}
              className="min-h-[44px] rounded-xl border border-[#3DDC97]/30 bg-[#3DDC97]/10 px-3 text-xs font-semibold text-[#3DDC97] transition-transform duration-150 active:scale-[0.97] cursor-pointer"
            >
              Invite Friend
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddPerson((v) => !v);
                setShowInvitePanel(false);
                setShowNewGroup(false);
              }}
              className="min-h-[44px] rounded-xl border border-white/[0.08] bg-[#1A1D24] px-3 text-xs font-semibold text-[#F5F7FA] transition-transform duration-150 active:scale-[0.97] cursor-pointer"
            >
              {showAddPerson ? 'Cancel' : '+ Person'}
            </button>
          </div>
        </header>

        {/* Group switcher when user is in multiple groups (or wants to create one) */}
        <div className="flex flex-wrap items-center gap-2">
          {groups.map((grp) => (
            <button
              key={grp.id}
              type="button"
              onClick={() => {
                setActiveGroupId(grp.id);
                setSearchParams({ groupId: grp.id });
              }}
              className={`min-h-[44px] rounded-full px-3.5 text-xs font-semibold cursor-pointer ${
                grp.id === activeGroupId
                  ? 'bg-[#3DDC97] text-[#0F1115]'
                  : 'border border-white/[0.08] bg-[#1A1D24] text-[#8A93A6]'
              }`}
            >
              {grp.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setShowNewGroup((v) => !v);
              setShowAddPerson(false);
              setShowInvitePanel(false);
            }}
            className="min-h-[44px] rounded-full border border-dashed border-white/[0.14] px-3.5 text-xs font-medium text-[#8A93A6] hover:text-[#F5F7FA] cursor-pointer"
          >
            + New group
          </button>
        </div>

        {showNewGroup && (
          <Card>
            <form onSubmit={handleCreateGroup} className="flex gap-2">
              <input
                type="text"
                placeholder="Group name (e.g. Roommates)"
                maxLength={60}
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border border-white/[0.08] bg-[#0F1115] px-3.5 text-sm text-[#F5F7FA] placeholder:text-[#8A93A6]/60 focus:border-[#3DDC97] focus:outline-none"
                autoFocus
                required
              />
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#3DDC97] px-4 text-sm font-semibold text-[#0F1115] cursor-pointer"
              >
                Create
              </button>
            </form>
          </Card>
        )}

        {showInvitePanel && (
          <Card className="space-y-3">
            <div>
              <p className="micro-label text-[#3DDC97]">Invite via Email</p>
              <p className="mt-1 text-xs text-[#8A93A6]">
                Send a secure join link to collaborate in real time.
              </p>
            </div>
            <form onSubmit={handleSendInvite} className="flex gap-2">
              <input
                type="email"
                placeholder="friend@university.edu"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border border-white/[0.08] bg-[#0F1115] px-3.5 text-sm text-[#F5F7FA] placeholder:text-[#8A93A6]/60 focus:border-[#3DDC97] focus:outline-none"
                autoFocus
                required
              />
              <button
                type="submit"
                disabled={isInviting}
                className="min-h-[44px] rounded-xl bg-[#3DDC97] px-4 text-sm font-semibold text-[#0F1115] disabled:opacity-50 cursor-pointer"
              >
                {isInviting ? '...' : 'Send'}
              </button>
            </form>
            {inviteMsg && <p className="text-xs text-[#3DDC97]">{inviteMsg}</p>}
          </Card>
        )}

        {showAddPerson && (
          <Card>
            <form onSubmit={handleAddPerson} className="flex gap-2">
              <input
                type="text"
                placeholder="Friend's name (e.g. Rohan)"
                maxLength={60}
                value={newPersonName}
                onChange={(e) => setNewPersonName(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border border-white/[0.08] bg-[#0F1115] px-3.5 text-sm text-[#F5F7FA] placeholder:text-[#8A93A6]/60 focus:border-[#3DDC97] focus:outline-none"
                autoFocus
                required
              />
              <button
                type="submit"
                disabled={isAddingPerson}
                className="min-h-[44px] rounded-xl bg-[#3DDC97] px-4 text-sm font-semibold text-[#0F1115] transition-transform duration-150 active:scale-[0.97] cursor-pointer"
              >
                Add
              </button>
            </form>
          </Card>
        )}

        {error && (
          <p className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/10 px-3.5 py-2.5 text-sm text-[#FF6B6B]">
            {error}
          </p>
        )}

        {/* People & Net Balances */}
        <section className="space-y-2">
          <h2 className="micro-label">People & Balances</h2>
          {isLoading ? (
            <Card>
              <p className="text-sm text-[#8A93A6]">Loading balances...</p>
            </Card>
          ) : (
            <div className="space-y-2">
              {balances.map((person, idx) => {
                const bal = person.netBalance;
                const balColor =
                  bal > 0
                    ? 'text-[#3DDC97]'
                    : bal < 0
                      ? 'text-[#FF6B6B]'
                      : 'text-[#8A93A6]';
                const balLabel =
                  bal > 0
                    ? `gets back ${formatMoney(bal, currency, { compactWhole: true })}`
                    : bal < 0
                      ? `owes ${formatMoney(Math.abs(bal), currency, { compactWhole: true })}`
                      : 'settled';

                return (
                  <button
                    key={person.personId}
                    type="button"
                    onClick={() => {
                      setSelectedPersonId(person.personId);
                      setRenameValue(person.name);
                      setPersonActionError(null);
                    }}
                    style={{ animationDelay: `${Math.min(idx, 10) * 40}ms` }}
                    className="card-surface flex min-h-[54px] w-full items-center justify-between px-4 py-3 text-left transition-transform duration-150 active:scale-[0.98] animate-card-in cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-[#F5F7FA]">
                      {person.isSelf ? `${person.name} (You)` : person.name}
                    </span>
                    <span className={`tabular-nums text-sm font-semibold ${balColor}`}>
                      {balLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Greedy Simplified Debts */}
        {simplifiedDebts.length > 0 && (
          <section className="space-y-2">
            <h2 className="micro-label">Suggested Settlements</h2>
            <Card className="space-y-2.5">
              {simplifiedDebts.map((debt, idx) => (
                <div
                  key={`${debt.fromPersonId}-${debt.toPersonId}-${idx}`}
                  className="flex min-h-[44px] items-center justify-between gap-2"
                >
                  <p className="text-sm text-[#F5F7FA]">
                    <span className="font-medium">{nameOf(debt.fromPersonId)}</span>
                    <span className="text-[#8A93A6]"> → </span>
                    <span className="font-medium">{nameOf(debt.toPersonId)}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setSettleConfig({
                        isOpen: true,
                        fromId: debt.fromPersonId,
                        toId: debt.toPersonId,
                        amount: debt.amount,
                      })
                    }
                    className="min-h-[44px] rounded-xl border border-[#3DDC97]/30 bg-[#3DDC97]/10 px-3 text-xs font-semibold text-[#3DDC97] tabular-nums transition-transform duration-150 active:scale-[0.97] cursor-pointer"
                  >
                    Settle {formatMoney(debt.amount, currency, { compactWhole: true })}
                  </button>
                </div>
              ))}
            </Card>
          </section>
        )}

        {/* Shared Group Entries */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="micro-label">All Group Entries</h2>
            <span className="text-xs text-[#8A93A6] tabular-nums">
              {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>

          {!isLoading && entries.length === 0 ? (
            <Card className="py-7 text-center">
              <p className="text-sm text-[#8A93A6]">
                No shared expenses yet. Invite a friend or tap{' '}
                <span className="text-[#F5F7FA]">+ Group expense</span>.
              </p>
            </Card>
          ) : (
            <div className="space-y-2">
              {entries.map((entry, idx) => {
                if (entry.type === 'settlement') {
                  const payeeId = entry.owedBy[0]?.personId || '';
                  return (
                    <div
                      key={entry.id}
                      style={{ animationDelay: `${Math.min(idx, 10) * 40}ms` }}
                      className="card-surface flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 animate-card-in"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-[#3DDC97]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#3DDC97]">
                            settled
                          </span>
                          <span className="truncate text-sm font-medium text-[#F5F7FA]">
                            {nameOf(entry.paidBy)} → {nameOf(payeeId)}
                          </span>
                        </div>
                        <p className="truncate text-xs text-[#8A93A6]">
                          {formatShortDate(entry.date)}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-sm font-semibold text-[#3DDC97]">
                          {formatMoney(entry.amount, currency, { compactWhole: true })}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteSettlement(entry.id)}
                          aria-label="Delete settlement"
                          className="min-h-[44px] px-2 text-xs text-[#FF6B6B] hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      setEditingEntry(entry);
                      setIsGroupSheetOpen(true);
                    }}
                    style={{ animationDelay: `${Math.min(idx, 10) * 40}ms` }}
                    className="card-surface flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-transform duration-150 active:scale-[0.98] animate-card-in cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#F5F7FA]">
                        {entry.note || (
                          <span className="capitalize">{entry.category || 'Expense'}</span>
                        )}
                      </p>
                      <p className="truncate text-xs text-[#8A93A6]">
                        Paid by {nameOf(entry.paidBy)} · Split {entry.owedBy.length} ·{' '}
                        {formatShortDate(entry.date)}
                      </p>
                    </div>
                    <span className="tabular-nums text-sm font-semibold text-[#F5F7FA]">
                      {formatMoney(entry.amount, currency, { compactWhole: true })}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Floating "+ Group expense" button */}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex justify-center px-5">
        <div className="pointer-events-auto flex w-full max-w-md justify-end">
          <button
            type="button"
            onClick={() => {
              setEditingEntry(null);
              setIsGroupSheetOpen(true);
            }}
            className="min-h-[48px] rounded-2xl bg-[#3DDC97] px-5 text-sm font-semibold text-[#0F1115] transition-transform duration-150 active:scale-[0.97] cursor-pointer"
          >
            + Group expense
          </button>
        </div>
      </div>

      <BottomNav />

      {/* Person History + Settle Up Sheet */}
      {selectedBalance && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 backdrop-blur-xs">
          <div
            className="w-full max-w-md rounded-t-[20px] border-t border-white/[0.08] bg-[#1A1D24] px-5 pt-4 pb-6 animate-card-in max-h-[88dvh] overflow-y-auto space-y-4"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedBalance.name} details`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="micro-label">Person History</p>
                <h2 className="text-xl font-bold text-[#F5F7FA]">
                  {selectedBalance.isSelf
                    ? `${selectedBalance.name} (You)`
                    : selectedBalance.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPersonId(null)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-end text-sm text-[#8A93A6] hover:text-[#F5F7FA] cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0F1115] px-4 py-3">
              <span className="text-sm text-[#8A93A6]">Net balance</span>
              <span
                className={`tabular-nums text-base font-bold ${
                  selectedBalance.netBalance > 0
                    ? 'text-[#3DDC97]'
                    : selectedBalance.netBalance < 0
                      ? 'text-[#FF6B6B]'
                      : 'text-[#8A93A6]'
                }`}
              >
                {selectedBalance.netBalance > 0
                  ? `Gets back ${formatMoney(selectedBalance.netBalance, currency, {
                      compactWhole: true,
                    })}`
                  : selectedBalance.netBalance < 0
                    ? `Owes ${formatMoney(Math.abs(selectedBalance.netBalance), currency, {
                        compactWhole: true,
                      })}`
                    : 'Settled'}
              </span>
            </div>

            {people.length > 1 && (
              <Button
                onClick={() => openSettleForPerson(selectedBalance)}
                variant="primary"
              >
                Settle up
              </Button>
            )}

            {/* Rename / Delete */}
            <form onSubmit={handleRenamePerson} className="flex gap-2">
              <input
                type="text"
                value={renameValue}
                maxLength={60}
                onChange={(e) => setRenameValue(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border border-white/[0.08] bg-[#0F1115] px-3 text-sm text-[#F5F7FA] focus:border-[#3DDC97] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[44px] rounded-xl border border-white/[0.08] bg-[#0F1115] px-3.5 text-xs font-semibold text-[#F5F7FA] cursor-pointer"
              >
                Rename
              </button>
              {!selectedBalance.isSelf && (
                <button
                  type="button"
                  onClick={() => handleDeletePerson(selectedBalance.personId)}
                  className="min-h-[44px] rounded-xl border border-[#FF6B6B]/30 bg-[#FF6B6B]/10 px-3.5 text-xs font-semibold text-[#FF6B6B] cursor-pointer"
                >
                  Delete
                </button>
              )}
            </form>

            {personActionError && (
              <p className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/10 px-3.5 py-2 text-sm text-[#FF6B6B]">
                {personActionError}
              </p>
            )}

            <div className="space-y-2">
              <p className="micro-label">Entries involving {selectedBalance.name}</p>
              {selectedPersonEntries.length === 0 ? (
                <p className="text-sm text-[#8A93A6]">No group entries yet.</p>
              ) : (
                selectedPersonEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0F1115] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <p className="truncate text-sm font-medium text-[#F5F7FA]">
                        {entry.type === 'settlement'
                          ? `Settlement: ${nameOf(entry.paidBy)} → ${nameOf(
                              entry.owedBy[0]?.personId || ''
                            )}`
                          : entry.note || entry.category}
                      </p>
                      <p className="text-xs text-[#8A93A6]">
                        {formatShortDate(entry.date)}
                      </p>
                    </div>
                    <span className="tabular-nums text-sm font-semibold text-[#F5F7FA]">
                      {formatMoney(entry.amount, currency, { compactWhole: true })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <AddGroupExpenseSheet
        isOpen={isGroupSheetOpen}
        onClose={() => {
          setIsGroupSheetOpen(false);
          setEditingEntry(null);
        }}
        onSaved={() => {
          if (activeGroupId) return loadGroupDetails(activeGroupId);
        }}
        onPersonAdded={(person) =>
          setPeople((prev) =>
            prev.some((p) => p.id === person.id) ? prev : [...prev, person]
          )
        }
        groupId={activeGroupId || undefined}
        people={people}
        selfPersonId={selfPersonId}
        currencySymbol={currency}
        editingEntry={editingEntry}
      />

      <SettleUpSheet
        isOpen={settleConfig.isOpen}
        onClose={() => setSettleConfig((prev) => ({ ...prev, isOpen: false }))}
        onSaved={() => {
          if (activeGroupId) return loadGroupDetails(activeGroupId);
        }}
        groupId={activeGroupId || undefined}
        people={people}
        currencySymbol={currency}
        initialFromId={settleConfig.fromId}
        initialToId={settleConfig.toId}
        initialAmountMinor={settleConfig.amount}
      />
    </div>
  );
}
