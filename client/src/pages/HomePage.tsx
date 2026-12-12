import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchBudget, type BudgetSummary } from '../api/budget';
import { fetchExpenses, type ExpenseItem } from '../api/expenses';
import { fetchGroups, fetchPeople, type PersonItem } from '../api/groups';
import { formatMoney } from '../utils/money';
import { formatShortDate, getBudgetPeriodLabel, getCurrentBudgetMonth } from '../utils/dates';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { BottomNav } from '../components/BottomNav';
import { MonthEndCard } from '../components/MonthEndCard';
import { AddExpenseSheet } from '../components/AddExpenseSheet';
import {
  AddGroupExpenseSheet,
  type GroupExpensePrefill,
} from '../components/AddGroupExpenseSheet';
import { SetBudgetSheet } from '../components/SetBudgetSheet';

function useCountUp(target: number, durationMs = 600): number {
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(0);

  useEffect(() => {
    const startVal = prevRef.current;
    const startTime = performance.now();
    let frameId = 0;

    function tick(now: number) {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startVal + (target - startVal) * eased);
      setDisplay(current);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        prevRef.current = target;
      }
    }

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target, durationMs]);

  return display;
}

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const resetDay = user?.budgetResetDay ?? 1;
  const currency = user?.currencySymbol ?? '₹';
  const activeMonth = getCurrentBudgetMonth(resetDay);

  const [budget, setBudget] = useState<BudgetSummary | null>(null);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [categories, setCategories] = useState<string[]>([
    'food',
    'transport',
    'clothing',
    'bills',
    'entertainment',
    'other',
  ]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isExpenseSheetOpen, setIsExpenseSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(null);
  const [isBudgetSheetOpen, setIsBudgetSheetOpen] = useState(false);
  const [people, setPeople] = useState<PersonItem[]>([]);
  const [defaultGroupId, setDefaultGroupId] = useState<string | undefined>(undefined);
  const [defaultSelfPersonId, setDefaultSelfPersonId] = useState<string | null>(null);
  const [isGroupSheetOpen, setIsGroupSheetOpen] = useState(false);
  const [groupPrefill, setGroupPrefill] = useState<GroupExpensePrefill | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [budgetRes, expensesRes] = await Promise.all([
        fetchBudget(activeMonth),
        fetchExpenses({ month: activeMonth, limit: 25, includeGroupMyShare: true }),
      ]);
      setBudget(budgetRes);
      setExpenses(expensesRes.expenses);
      setCategories(expensesRes.categories);
    } catch {
      setError('Could not load budget data.');
    } finally {
      setIsLoading(false);
    }
  }, [activeMonth]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const remainingTarget = budget?.remainingAmount ?? 0;
  const animatedRemaining = useCountUp(remainingTarget, 600);
  const isOverBudget = (budget?.hasBudget ?? false) && remainingTarget < 0;

  const progressPct =
    budget && budget.totalAmount > 0
      ? Math.min(100, Math.round((budget.spentAmount / budget.totalAmount) * 100))
      : 0;

  const lastPersonalExpense = expenses.find((e) => !e.isGroup) ?? null;

  return (
    <div className="min-h-dvh bg-[#0F1115] pb-24">
      <main className="mx-auto w-full max-w-md space-y-4 px-5 pt-6">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div>
            <p className="micro-label">{getBudgetPeriodLabel(activeMonth, resetDay)}</p>
            <h1 className="text-xl font-bold tracking-tight text-[#F5F7FA]">
              Hi, {user?.username}
            </h1>
          </div>
          <Link
            to="/settings"
            aria-label="Settings"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl border border-white/[0.06] bg-[#1A1D24] text-sm font-medium text-[#8A93A6] hover:text-[#F5F7FA]"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.42 1.09H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </Link>
        </header>

        {/* Hero Budget Card */}
        <Card className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="micro-label">Money left this month</p>
              <div
                className={`mt-1 tabular-nums text-[44px] leading-none font-bold tracking-tight ${
                  isOverBudget ? 'text-[#FF6B6B]' : 'text-[#3DDC97]'
                }`}
              >
                {isLoading
                  ? '—'
                  : formatMoney(animatedRemaining, currency, { compactWhole: true })}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsBudgetSheetOpen(true)}
              className="min-h-[44px] rounded-xl px-2.5 text-xs font-medium text-[#8A93A6] hover:text-[#F5F7FA] cursor-pointer"
            >
              {budget?.hasBudget ? 'Edit budget' : 'Set budget'}
            </button>
          </div>

          {/* Runway subline */}
          <p className="text-sm text-[#8A93A6]">
            {isLoading ? (
              'Calculating runway...'
            ) : !budget?.hasBudget ? (
              <button
                type="button"
                onClick={() => setIsBudgetSheetOpen(true)}
                className="text-[#3DDC97] hover:underline cursor-pointer"
              >
                Set a monthly budget to see runway
              </button>
            ) : isOverBudget ? (
              <span className="text-[#FF6B6B]">
                Over budget by{' '}
                {formatMoney(Math.abs(budget.remainingAmount), currency, {
                  compactWhole: true,
                })}
              </span>
            ) : (
              `~${budget.runwayDays} ${budget.runwayDays === 1 ? 'day' : 'days'} at this rate`
            )}
          </p>

          {/* Thin progress bar */}
          <div
            onClick={() => setIsBudgetSheetOpen(true)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setIsBudgetSheetOpen(true);
            }}
            className="space-y-1.5 cursor-pointer"
          >
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isOverBudget ? 'bg-[#FF6B6B]' : 'bg-[#3DDC97]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {budget?.hasBudget && (
              <div className="flex justify-between text-xs text-[#8A93A6] tabular-nums">
                <span>
                  Spent {formatMoney(budget.spentAmount, currency, { compactWhole: true })}
                </span>
                <span>
                  of {formatMoney(budget.totalAmount, currency, { compactWhole: true })}
                </span>
              </div>
            )}
          </div>
        </Card>

        {/* Primary Action Buttons */}
        <div className="grid grid-cols-2 gap-3 animate-card-in" style={{ animationDelay: '40ms' }}>
          <Button
            onClick={() => {
              setEditingExpense(null);
              setIsExpenseSheetOpen(true);
            }}
          >
            Add expense
          </Button>
          <Button variant="secondary" onClick={() => navigate('/groups')}>
            Groups
          </Button>
        </div>

        {error && (
          <p className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/10 px-3.5 py-2.5 text-sm text-[#FF6B6B]">
            {error}
          </p>
        )}

        {/* Informational Month-End Review Card */}
        <MonthEndCard budget={budget} currencySymbol={currency} />

        {/* Recent Transactions */}
        <section className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="micro-label">Recent expenses</h2>
            <span className="text-xs text-[#8A93A6] tabular-nums">
              {expenses.length} {expenses.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>

          {!isLoading && expenses.length === 0 ? (
            <Card className="py-8 text-center">
              <p className="text-sm text-[#8A93A6]">
                No expenses yet this period. Tap <span className="text-[#F5F7FA]">Add expense</span> to log one in 3 taps.
              </p>
            </Card>
          ) : (
            <div className="space-y-2">
              {expenses.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.isGroup) {
                      navigate('/groups');
                      return;
                    }
                    setEditingExpense(item);
                    setIsExpenseSheetOpen(true);
                  }}
                  style={{ animationDelay: `${Math.min(idx, 10) * 40}ms` }}
                  className="card-surface flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-transform duration-150 active:scale-[0.98] animate-card-in cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold capitalize text-[#F5F7FA]">
                        {item.category}
                      </span>
                      {item.isGroup && (
                        <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#8A93A6]">
                          group
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-[#8A93A6]">
                      {formatShortDate(item.date)}
                      {item.note ? ` · ${item.note}` : ''}
                    </p>
                  </div>
                  <span className="tabular-nums text-sm font-semibold text-[#F5F7FA]">
                    {formatMoney(item.amount, currency, { compactWhole: true })}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      <BottomNav />

      <AddExpenseSheet
        isOpen={isExpenseSheetOpen}
        onClose={() => {
          setIsExpenseSheetOpen(false);
          setEditingExpense(null);
        }}
        onSaved={loadData}
        onSwitchToGroup={async (prefill) => {
          setIsExpenseSheetOpen(false);
          setEditingExpense(null);
          setGroupPrefill(prefill);
          try {
            let gid = defaultGroupId;
            if (!gid) {
              const grpRes = await fetchGroups();
              const firstGroup = grpRes.groups[0];
              if (firstGroup) {
                gid = firstGroup.id;
                setDefaultGroupId(firstGroup.id);
                setDefaultSelfPersonId(firstGroup.myPersonId);
              }
            }
            if (people.length === 0) {
              const res = await fetchPeople(gid);
              setPeople(res.people);
            }
          } catch {
            // Sheet will show empty people gracefully if offline
          }
          setIsGroupSheetOpen(true);
        }}
        currencySymbol={currency}
        categories={categories}
        lastPersonalExpense={lastPersonalExpense}
        editingExpense={editingExpense}
      />

      <AddGroupExpenseSheet
        isOpen={isGroupSheetOpen}
        onClose={() => {
          setIsGroupSheetOpen(false);
          setGroupPrefill(null);
        }}
        onSaved={loadData}
        onPersonAdded={(person) =>
          setPeople((prev) =>
            prev.some((p) => p.id === person.id) ? prev : [...prev, person]
          )
        }
        groupId={defaultGroupId}
        people={people}
        selfPersonId={defaultSelfPersonId ?? user?.selfPersonId ?? null}
        currencySymbol={currency}
        editingEntry={null}
        prefill={groupPrefill}
      />

      <SetBudgetSheet
        isOpen={isBudgetSheetOpen}
        onClose={() => setIsBudgetSheetOpen(false)}
        onSaved={loadData}
        month={activeMonth}
        resetDay={resetDay}
        currencySymbol={currency}
        currentTotalAmount={budget?.totalAmount ?? 0}
      />
    </div>
  );
}
