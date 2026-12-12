import { useEffect, useState, type FormEvent } from 'react';
import { createExpense, deleteExpense, updateExpense, type ExpenseItem } from '../api/expenses';
import { ApiError } from '../api/client';
import { formatMoney, minorToInputString, parseMajorToMinor } from '../utils/money';
import { toLocalDateString } from '../utils/dates';
import { Button } from './ui/Button';
import type { GroupExpensePrefill } from './AddGroupExpenseSheet';

interface AddExpenseSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  onSwitchToGroup?: (prefill: GroupExpensePrefill) => void;
  currencySymbol: string;
  categories: string[];
  lastPersonalExpense: ExpenseItem | null;
  editingExpense: ExpenseItem | null;
}

const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];

export function AddExpenseSheet({
  isOpen,
  onClose,
  onSaved,
  onSwitchToGroup,
  currencySymbol,
  categories,
  lastPersonalExpense,
  editingExpense,
}: AddExpenseSheetProps) {
  const [amountText, setAmountText] = useState('0');
  const [category, setCategory] = useState(categories[0] || 'food');
  const [customCategory, setCustomCategory] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [date, setDate] = useState(() => toLocalDateString());
  const [note, setNote] = useState('');
  const [addToGroup, setAddToGroup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setAddToGroup(false);
    setShowCustomInput(false);
    setCustomCategory('');

    if (editingExpense) {
      setAmountText(minorToInputString(editingExpense.amount));
      setCategory(editingExpense.category);
      setDate(editingExpense.date);
      setNote(editingExpense.note || '');
    } else {
      setAmountText('0');
      setCategory(categories[0] || 'food');
      setDate(toLocalDateString());
      setNote('');
    }
  }, [isOpen, editingExpense, categories]);

  if (!isOpen) return null;

  function handlePadPress(key: string) {
    setError(null);
    setAmountText((prev) => {
      if (key === '⌫') {
        const next = prev.slice(0, -1);
        return next === '' ? '0' : next;
      }
      if (key === '.') {
        if (prev.includes('.')) return prev;
        return `${prev}.`;
      }
      if (prev === '0') {
        return key;
      }
      const [, frac] = prev.split('.');
      if (frac !== undefined && frac.length >= 2) {
        return prev;
      }
      if (prev.length >= 10) return prev;
      return `${prev}${key}`;
    });
  }

  async function handleRepeatLast() {
    if (!lastPersonalExpense || isSaving) return;
    setError(null);
    setIsSaving(true);
    try {
      await createExpense({
        amount: lastPersonalExpense.amount,
        category: lastPersonalExpense.category,
        date: toLocalDateString(),
        note: lastPersonalExpense.note,
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to repeat expense.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (addToGroup) {
      setError('Group splits will be enabled in Step 3. Turn off "Add to group" for personal expenses.');
      return;
    }

    const minorAmount = parseMajorToMinor(amountText);
    if (!minorAmount) {
      setError('Enter an amount greater than 0.');
      return;
    }

    const finalCategory = (showCustomInput ? customCategory : category).trim().toLowerCase();
    if (!finalCategory) {
      setError('Choose or enter a category.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingExpense) {
        await updateExpense(editingExpense.id, {
          amount: minorAmount,
          category: finalCategory,
          date,
          note: note.trim(),
        });
      } else {
        await createExpense({
          amount: minorAmount,
          category: finalCategory,
          date,
          note: note.trim() || undefined,
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save expense.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingExpense || isSaving) return;
    setError(null);
    setIsSaving(true);
    try {
      await deleteExpense(editingExpense.id);
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete expense.');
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
        aria-label={editingExpense ? 'Edit expense' : 'Add expense'}
      >
        <div className="mb-3 flex items-center justify-between">
          <p className="micro-label">
            {editingExpense ? 'Edit Expense' : 'Quick Expense'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-end text-sm text-[#8A93A6] hover:text-[#F5F7FA] cursor-pointer"
          >
            Close
          </button>
        </div>

        {!editingExpense && lastPersonalExpense && (
          <button
            type="button"
            onClick={handleRepeatLast}
            disabled={isSaving}
            className="mb-3 flex min-h-[44px] w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#0F1115] px-3.5 py-2 text-left text-sm transition-transform duration-150 active:scale-[0.97] cursor-pointer"
          >
            <span className="text-[#8A93A6]">
              Repeat last:{' '}
              <span className="capitalize text-[#F5F7FA]">
                {lastPersonalExpense.category}
              </span>
            </span>
            <span className="tabular-nums font-semibold text-[#3DDC97]">
              {formatMoney(lastPersonalExpense.amount, currencySymbol, {
                compactWhole: true,
              })}
            </span>
          </button>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount Display */}
          <div className="rounded-2xl border border-white/[0.06] bg-[#0F1115] px-4 py-3 text-center">
            <p className="micro-label mb-1">Amount</p>
            <div className="tabular-nums text-4xl font-bold tracking-tight text-[#F5F7FA]">
              {currencySymbol}
              {amountText}
            </div>
          </div>

          {/* Numeric Pad */}
          <div className="grid grid-cols-3 gap-2">
            {PAD_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handlePadPress(key)}
                className="min-h-[44px] rounded-xl border border-white/[0.06] bg-[#0F1115] text-lg font-semibold text-[#F5F7FA] tabular-nums transition-transform duration-100 active:scale-[0.97] hover:bg-white/[0.04] cursor-pointer"
              >
                {key}
              </button>
            ))}
          </div>

          {/* Categories (recent first) */}
          <div className="space-y-2">
            <p className="micro-label">Category</p>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = !showCustomInput && category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setShowCustomInput(false);
                      setCategory(cat);
                    }}
                    className={`min-h-[44px] rounded-full px-4 text-sm font-medium capitalize transition-transform duration-100 active:scale-[0.97] cursor-pointer ${
                      active
                        ? 'bg-[#3DDC97] text-[#0F1115]'
                        : 'border border-white/[0.08] bg-[#0F1115] text-[#F5F7FA]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowCustomInput((v) => !v)}
                className={`min-h-[44px] rounded-full px-4 text-sm font-medium transition-transform duration-100 active:scale-[0.97] cursor-pointer ${
                  showCustomInput
                    ? 'bg-[#3DDC97] text-[#0F1115]'
                    : 'border border-dashed border-white/[0.14] bg-transparent text-[#8A93A6]'
                }`}
              >
                + Custom
              </button>
            </div>

            {showCustomInput && (
              <input
                type="text"
                placeholder="New category name (e.g. books)"
                maxLength={40}
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#0F1115] px-3.5 text-sm text-[#F5F7FA] focus:border-[#3DDC97] focus:outline-none"
                autoFocus
              />
            )}
          </div>

          {/* Date & Note */}
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="date"
              aria-label="Date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-white/[0.08] bg-[#0F1115] px-3 text-sm text-[#F5F7FA] focus:border-[#3DDC97] focus:outline-none"
              required
            />
            <input
              type="text"
              aria-label="Note"
              placeholder="Note (optional)"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[44px] rounded-xl border border-white/[0.08] bg-[#0F1115] px-3 text-sm text-[#F5F7FA] placeholder:text-[#8A93A6]/60 focus:border-[#3DDC97] focus:outline-none"
            />
          </div>

          {/* Add to group toggle (off by default) */}
          {!editingExpense && (
            <label className="flex min-h-[44px] items-center justify-between rounded-xl border border-white/[0.06] bg-[#0F1115] px-3.5 cursor-pointer">
              <span className="text-sm text-[#F5F7FA]">Add to group</span>
              <input
                type="checkbox"
                checked={addToGroup}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setAddToGroup(checked);
                  if (checked && onSwitchToGroup) {
                    const finalCat = (showCustomInput ? customCategory : category)
                      .trim()
                      .toLowerCase();
                    onSwitchToGroup({
                      amountText,
                      category: finalCat || 'food',
                      date,
                      note: note.trim(),
                    });
                  }
                }}
                className="h-5 w-5 accent-[#3DDC97]"
              />
            </label>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/10 px-3.5 py-2 text-sm text-[#FF6B6B]"
            >
              {error}
            </p>
          )}

          <div className="flex gap-2.5 pt-1">
            {editingExpense && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isSaving}
                className="min-h-[44px] rounded-2xl border border-[#FF6B6B]/30 bg-[#FF6B6B]/10 px-4 text-sm font-semibold text-[#FF6B6B] transition-transform duration-150 active:scale-[0.97] cursor-pointer"
              >
                Delete
              </button>
            )}
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving...' : editingExpense ? 'Update' : 'Save'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
