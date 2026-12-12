import { useEffect, useState, type FormEvent } from 'react';
import {
  createGroupExpense,
  createPerson,
  deleteGroupExpense,
  updateGroupExpense,
  type GroupEntry,
  type PersonItem,
} from '../api/groups';
import { ApiError } from '../api/client';
import { formatMoney, minorToInputString, parseMajorToMinor } from '../utils/money';
import { toLocalDateString } from '../utils/dates';
import { Button } from './ui/Button';

export interface GroupExpensePrefill {
  amountText?: string;
  category?: string;
  date?: string;
  note?: string;
}

interface AddGroupExpenseSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  onPersonAdded?: (person: PersonItem) => void;
  groupId?: string;
  people: PersonItem[];
  selfPersonId: string | null;
  currencySymbol: string;
  editingEntry: GroupEntry | null;
  prefill?: GroupExpensePrefill | null;
}

const DEFAULT_CATS = ['food', 'transport', 'bills', 'entertainment', 'clothing', 'other'];

export function AddGroupExpenseSheet({
  isOpen,
  onClose,
  onSaved,
  onPersonAdded,
  groupId,
  people,
  selfPersonId,
  currencySymbol,
  editingEntry,
  prefill,
}: AddGroupExpenseSheetProps) {
  const [localPeople, setLocalPeople] = useState<PersonItem[]>(people);
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('food');
  const [date, setDate] = useState(() => toLocalDateString());
  const [paidBy, setPaidBy] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [splitMode, setSplitMode] = useState<'equal' | 'custom'>('equal');
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Task 1: inline "+ Add Person" state inside the sheet
  const [showInlineAddPerson, setShowInlineAddPerson] = useState(false);
  const [inlinePersonName, setInlinePersonName] = useState('');
  const [isAddingPerson, setIsAddingPerson] = useState(false);

  useEffect(() => {
    setLocalPeople(people);
  }, [people]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setShowInlineAddPerson(false);
    setInlinePersonName('');
    setLocalPeople(people);

    if (editingEntry) {
      setAmountInput(minorToInputString(editingEntry.amount));
      setNote(editingEntry.note || '');
      setCategory(editingEntry.category || 'food');
      setDate(editingEntry.date);
      setPaidBy(editingEntry.paidBy);

      const ids = editingEntry.owedBy.map((o) => o.personId);
      setSelectedIds(ids);

      const n = editingEntry.owedBy.length || 1;
      const base = Math.floor(editingEntry.amount / n);
      const rem = editingEntry.amount % n;
      const looksEqual = editingEntry.owedBy.every(
        (item, idx) => item.amount === (idx < rem ? base + 1 : base)
      );

      setSplitMode(looksEqual ? 'equal' : 'custom');
      const map: Record<string, string> = {};
      for (const item of editingEntry.owedBy) {
        map[item.personId] = minorToInputString(item.amount);
      }
      setCustomAmounts(map);
    } else {
      setAmountInput(
        prefill?.amountText && prefill.amountText !== '0' ? prefill.amountText : ''
      );
      setNote(prefill?.note || '');
      setCategory(prefill?.category || 'food');
      setDate(prefill?.date || toLocalDateString());
      setPaidBy(selfPersonId || people[0]?.id || '');
      setSelectedIds(people.map((p) => p.id));
      setSplitMode('equal');
      setCustomAmounts({});
    }
    // Intentionally initialize only when sheet opens or target entry changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingEntry, prefill]);

  if (!isOpen) return null;

  const parsedTotal = parseMajorToMinor(amountInput) ?? 0;

  function toggleParticipant(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  // Compute exact integer share per ticked person (matching server splitEqualInt)
  const exactEqualShareMap = new Map<string, number>();
  if (parsedTotal > 0 && selectedIds.length > 0) {
    const base = Math.floor(parsedTotal / selectedIds.length);
    const remainder = parsedTotal % selectedIds.length;
    selectedIds.forEach((pid, idx) => {
      exactEqualShareMap.set(pid, idx < remainder ? base + 1 : base);
    });
  }

  let customSum = 0;
  let customValid = true;
  if (splitMode === 'custom') {
    for (const pid of selectedIds) {
      const val = parseMajorToMinor(customAmounts[pid] || '0', true);
      if (val === null) {
        customValid = false;
      } else {
        customSum += val;
      }
    }
  }
  const customDiff = parsedTotal - customSum;

  const isFormInvalid =
    parsedTotal <= 0 ||
    selectedIds.length === 0 ||
    !paidBy ||
    (splitMode === 'custom' && (!customValid || customDiff !== 0));

  async function handleInlineAddPerson() {
    const trimmed = inlinePersonName.trim();
    if (!trimmed || isAddingPerson) return;

    setError(null);
    setIsAddingPerson(true);
    try {
      const { person } = await createPerson(trimmed, groupId);
      setLocalPeople((prev) => [...prev, person]);
      setSelectedIds((prev) => (prev.includes(person.id) ? prev : [...prev, person.id]));
      setInlinePersonName('');
      setShowInlineAddPerson(false);
      onPersonAdded?.(person);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add person.');
    } finally {
      setIsAddingPerson(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (isFormInvalid) {
      setError('Enter a valid amount and tick at least one participant.');
      return;
    }

    setIsSaving(true);
    try {
      const payload =
        splitMode === 'equal'
          ? {
              ...(groupId ? { groupId } : {}),
              amount: parsedTotal,
              category: category.trim().toLowerCase() || 'other',
              date,
              note: note.trim(),
              paidBy,
              splitMode: 'equal' as const,
              participantIds: selectedIds,
            }
          : {
              ...(groupId ? { groupId } : {}),
              amount: parsedTotal,
              category: category.trim().toLowerCase() || 'other',
              date,
              note: note.trim(),
              paidBy,
              splitMode: 'custom' as const,
              owedBy: selectedIds.map((personId) => ({
                personId,
                amount: parseMajorToMinor(customAmounts[personId] || '0', true) ?? 0,
              })),
            };

      if (editingEntry) {
        await updateGroupExpense(editingEntry.id, payload);
      } else {
        await createGroupExpense({
          ...payload,
          note: payload.note || undefined,
        });
      }

      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save group expense.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingEntry || isSaving) return;
    setError(null);
    setIsSaving(true);
    try {
      await deleteGroupExpense(editingEntry.id);
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete group expense.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 backdrop-blur-xs">
      <div
        className="w-full max-w-md rounded-t-[20px] border-t border-white/[0.08] bg-[#1A1D24] px-5 pt-4 pb-6 animate-card-in max-h-[92dvh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label={editingEntry ? 'Edit group expense' : 'Add group expense'}
      >
        <div className="mb-4 flex items-center justify-between">
          <p className="micro-label">
            {editingEntry ? 'Edit Group Expense' : 'Group Expense'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-end text-sm text-[#8A93A6] hover:text-[#F5F7FA] cursor-pointer"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount & Date */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label htmlFor="grp-amount" className="micro-label block">
                Amount ({currencySymbol})
              </label>
              <input
                id="grp-amount"
                type="text"
                inputMode="decimal"
                placeholder="600"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#0F1115] px-3.5 text-lg font-bold text-[#F5F7FA] tabular-nums focus:border-[#3DDC97] focus:outline-none"
                autoFocus
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="grp-date" className="micro-label block">
                Date
              </label>
              <input
                id="grp-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#0F1115] px-3 text-sm text-[#F5F7FA] focus:border-[#3DDC97] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="grp-note" className="micro-label block">
              Description
            </label>
            <input
              id="grp-note"
              type="text"
              placeholder="Dinner, cab, groceries..."
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#0F1115] px-3.5 text-sm text-[#F5F7FA] placeholder:text-[#8A93A6]/60 focus:border-[#3DDC97] focus:outline-none"
            />
          </div>

          {/* Category */}
          <div className="space-y-1.5">
            <p className="micro-label">Category</p>
            <div className="flex flex-wrap gap-2">
              {DEFAULT_CATS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[44px] rounded-full px-3.5 text-xs font-medium capitalize cursor-pointer ${
                    category === cat
                      ? 'bg-[#3DDC97] text-[#0F1115]'
                      : 'border border-white/[0.08] bg-[#0F1115] text-[#F5F7FA]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Payer selector */}
          <div className="space-y-1.5">
            <p className="micro-label">Paid by</p>
            <div className="flex flex-wrap gap-2">
              {localPeople.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => setPaidBy(person.id)}
                  className={`min-h-[44px] rounded-xl px-3.5 text-sm font-medium transition-transform duration-100 active:scale-[0.97] cursor-pointer ${
                    paidBy === person.id
                      ? 'bg-[#3DDC97] text-[#0F1115]'
                      : 'border border-white/[0.08] bg-[#0F1115] text-[#F5F7FA]'
                  }`}
                >
                  {person.isSelf ? `${person.name} (You)` : person.name}
                </button>
              ))}
            </div>
          </div>

          {/* Split mode & participants */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="micro-label">Split among ticked</p>
              <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#0F1115] p-1">
                {(['equal', 'custom'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSplitMode(mode)}
                    className={`min-h-[44px] rounded-lg px-3.5 text-xs font-semibold capitalize cursor-pointer ${
                      splitMode === mode
                        ? 'bg-[#3DDC97] text-[#0F1115]'
                        : 'text-[#8A93A6]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {localPeople.map((person) => {
                const checked = selectedIds.includes(person.id);
                const exactShare = exactEqualShareMap.get(person.id);

                return (
                  <div
                    key={person.id}
                    className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0F1115] px-3.5 py-2"
                  >
                    <label className="flex flex-1 items-center gap-3 min-h-[44px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleParticipant(person.id)}
                        className="h-5 w-5 accent-[#3DDC97]"
                      />
                      <span className="text-sm font-medium text-[#F5F7FA]">
                        {person.isSelf ? `${person.name} (You)` : person.name}
                      </span>
                    </label>

                    {checked && splitMode === 'equal' && (
                      <span className="tabular-nums text-xs font-semibold text-[#F5F7FA]">
                        {exactShare !== undefined
                          ? formatMoney(exactShare, currencySymbol, {
                              compactWhole: true,
                            })
                          : '—'}
                      </span>
                    )}

                    {checked && splitMode === 'custom' && (
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Custom share for ${person.name}`}
                        placeholder="0"
                        value={customAmounts[person.id] ?? ''}
                        onChange={(e) =>
                          setCustomAmounts((prev) => ({
                            ...prev,
                            [person.id]: e.target.value,
                          }))
                        }
                        className="min-h-[44px] w-24 rounded-lg border border-white/[0.1] bg-[#1A1D24] px-2.5 text-right text-sm text-[#F5F7FA] tabular-nums focus:border-[#3DDC97] focus:outline-none"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Inline "+ Add Person" */}
            {!showInlineAddPerson ? (
              <button
                type="button"
                onClick={() => setShowInlineAddPerson(true)}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-dashed border-white/[0.14] text-xs font-semibold text-[#8A93A6] hover:text-[#F5F7FA] cursor-pointer"
              >
                + Add Person
              </button>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Person name"
                  maxLength={60}
                  value={inlinePersonName}
                  onChange={(e) => setInlinePersonName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleInlineAddPerson();
                    }
                  }}
                  className="min-h-[44px] flex-1 rounded-xl border border-white/[0.08] bg-[#0F1115] px-3 text-sm text-[#F5F7FA] placeholder:text-[#8A93A6]/60 focus:border-[#3DDC97] focus:outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => void handleInlineAddPerson()}
                  disabled={isAddingPerson || !inlinePersonName.trim()}
                  className="min-h-[44px] rounded-xl bg-[#3DDC97] px-4 text-xs font-semibold text-[#0F1115] disabled:opacity-50 cursor-pointer"
                >
                  {isAddingPerson ? '...' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInlineAddPerson(false);
                    setInlinePersonName('');
                  }}
                  className="min-h-[44px] px-2 text-xs text-[#8A93A6] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            {splitMode === 'custom' && parsedTotal > 0 && (
              <p
                className={`text-xs tabular-nums ${
                  customDiff === 0 ? 'text-[#3DDC97]' : 'text-[#FF6B6B]'
                }`}
              >
                {customDiff === 0
                  ? 'Split matches total exactly.'
                  : customDiff > 0
                    ? `${formatMoney(customDiff, currencySymbol, {
                        compactWhole: true,
                      })} left to assign`
                    : `Over by ${formatMoney(Math.abs(customDiff), currencySymbol, {
                        compactWhole: true,
                      })}`}
              </p>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/10 px-3.5 py-2 text-sm text-[#FF6B6B]"
            >
              {error}
            </p>
          )}

          <div className="flex gap-2.5 pt-1">
            {editingEntry && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isSaving}
                className="min-h-[44px] rounded-2xl border border-[#FF6B6B]/30 bg-[#FF6B6B]/10 px-4 text-sm font-semibold text-[#FF6B6B] transition-transform duration-150 active:scale-[0.97] cursor-pointer"
              >
                Delete
              </button>
            )}
            <Button type="submit" disabled={isSaving || isFormInvalid}>
              {isSaving ? 'Saving...' : editingEntry ? 'Update' : 'Save'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
