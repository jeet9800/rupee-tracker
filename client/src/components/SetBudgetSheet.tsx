import { useEffect, useState, type FormEvent } from 'react';
import { saveBudget } from '../api/budget';
import { ApiError } from '../api/client';
import { minorToInputString, parseMajorToMinor } from '../utils/money';
import { getBudgetPeriodLabel } from '../utils/dates';
import { Button } from './ui/Button';
import { Input } from './ui/Input';

interface SetBudgetSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  month: string;
  resetDay: number;
  currencySymbol: string;
  currentTotalAmount: number;
}

export function SetBudgetSheet({
  isOpen,
  onClose,
  onSaved,
  month,
  resetDay,
  currencySymbol,
  currentTotalAmount,
}: SetBudgetSheetProps) {
  const [amountInput, setAmountInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setAmountInput(currentTotalAmount > 0 ? minorToInputString(currentTotalAmount) : '');
  }, [isOpen, currentTotalAmount]);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const minor = parseMajorToMinor(amountInput, true);
    if (minor === null) {
      setError('Enter a valid non-negative amount.');
      return;
    }

    setIsSaving(true);
    try {
      await saveBudget({ month, totalAmount: minor });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save budget.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 backdrop-blur-xs">
      <div
        className="w-full max-w-md rounded-t-[20px] border-t border-white/[0.08] bg-[#1A1D24] px-5 pt-4 pb-6 animate-card-in"
        role="dialog"
        aria-modal="true"
        aria-label="Set monthly budget"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="micro-label">Monthly Budget</p>
            <p className="text-sm text-[#F5F7FA]">{getBudgetPeriodLabel(month, resetDay)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-end text-sm text-[#8A93A6] hover:text-[#F5F7FA] cursor-pointer"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label={`Total budget (${currencySymbol})`}
            type="text"
            inputMode="decimal"
            placeholder="10000"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            autoFocus
            required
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
            {isSaving ? 'Saving...' : 'Save Budget'}
          </Button>
        </form>
      </div>
    </div>
  );
}
