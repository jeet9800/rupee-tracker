import { useEffect, useState, type FormEvent } from 'react';
import { createSettlement, type PersonItem } from '../api/groups';
import { ApiError } from '../api/client';
import { minorToInputString, parseMajorToMinor } from '../utils/money';
import { toLocalDateString } from '../utils/dates';
import { Button } from './ui/Button';
import { Input } from './ui/Input';

interface SettleUpSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  groupId?: string;
  people: PersonItem[];
  currencySymbol: string;
  initialFromId: string;
  initialToId: string;
  initialAmountMinor: number;
}

export function SettleUpSheet({
  isOpen,
  onClose,
  onSaved,
  groupId,
  people,
  currencySymbol,
  initialFromId,
  initialToId,
  initialAmountMinor,
}: SettleUpSheetProps) {
  const [paidBy, setPaidBy] = useState(initialFromId);
  const [toPersonId, setToPersonId] = useState(initialToId);
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(() => toLocalDateString());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setPaidBy(initialFromId);
    setToPersonId(initialToId);
    setAmountInput(
      initialAmountMinor > 0 ? minorToInputString(initialAmountMinor) : ''
    );
    setDate(toLocalDateString());
    setNote('');
  }, [isOpen, initialFromId, initialToId, initialAmountMinor]);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!paidBy || !toPersonId || paidBy === toPersonId) {
      setError('Choose two different people.');
      return;
    }

    const minor = parseMajorToMinor(amountInput);
    if (!minor) {
      setError('Enter an amount greater than 0.');
      return;
    }

    setIsSaving(true);
    try {
      await createSettlement({
        ...(groupId ? { groupId } : {}),
        paidBy,
        toPersonId,
        amount: minor,
        date,
        note: note.trim() || undefined,
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record settlement.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs">
      <div
        className="w-full max-w-md rounded-t-[20px] border-t border-white/[0.08] bg-[#1A1D24] px-5 pt-4 pb-6 animate-card-in"
        role="dialog"
        aria-modal="true"
        aria-label="Settle up"
      >
        <div className="mb-4 flex items-center justify-between">
          <p className="micro-label text-[#3DDC97]">Record Settlement</p>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-end text-sm text-[#8A93A6] hover:text-[#F5F7FA] cursor-pointer"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label htmlFor="settle-from" className="micro-label block">
                Who paid
              </label>
              <select
                id="settle-from"
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#0F1115] px-3 text-sm text-[#F5F7FA] focus:border-[#3DDC97] focus:outline-none"
              >
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.isSelf ? `${p.name} (You)` : p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settle-to" className="micro-label block">
                Paid to
              </label>
              <select
                id="settle-to"
                value={toPersonId}
                onChange={(e) => setToPersonId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#0F1115] px-3 text-sm text-[#F5F7FA] focus:border-[#3DDC97] focus:outline-none"
              >
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.isSelf ? `${p.name} (You)` : p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Input
              label={`Amount (${currencySymbol})`}
              type="text"
              inputMode="decimal"
              placeholder="250"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              required
            />
            <Input
              label="Date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          <Input
            label="Note (optional)"
            type="text"
            placeholder="UPI / cash"
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/10 px-3.5 py-2 text-sm text-[#FF6B6B]"
            >
              {error}
            </p>
          )}

          <Button type="submit" disabled={isSaving}>
            {isSaving ? 'Recording...' : 'Confirm settlement'}
          </Button>
        </form>
      </div>
    </div>
  );
}
