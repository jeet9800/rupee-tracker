import { useEffect, useState } from 'react';
import type { BudgetSummary } from '../api/budget';
import { formatMoney } from '../utils/money';
import { toLocalDateString } from '../utils/dates';
import { Card } from './ui/Card';

interface MonthEndCardProps {
  budget: BudgetSummary | null;
  currencySymbol: string;
}

function isNearPeriodEnd(periodEndStr: string): boolean {
  const todayStr = toLocalDateString();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [ey, em, ed] = periodEndStr.split('-').map(Number);

  const todayUtc = Date.UTC(ty, tm - 1, td);
  const endUtc = Date.UTC(ey, em - 1, ed);
  const diffDays = Math.round((endUtc - todayUtc) / (24 * 60 * 60 * 1000));
  return diffDays <= 2;
}

export function MonthEndCard({ budget, currencySymbol }: MonthEndCardProps) {
  const autoExpand = budget ? isNearPeriodEnd(budget.periodEnd) : false;
  const [isExpanded, setIsExpanded] = useState(autoExpand);

  useEffect(() => {
    setIsExpanded(autoExpand);
  }, [autoExpand]);

  if (!budget) return null;

  const spentStr = formatMoney(budget.spentAmount, currencySymbol, {
    compactWhole: true,
  });
  const totalStr = budget.hasBudget
    ? formatMoney(budget.totalAmount, currencySymbol, { compactWhole: true })
    : 'no budget set';
  const owedStr = formatMoney(budget.owedToMe.total, currencySymbol, {
    compactWhole: true,
  });
  const peopleLabel =
    budget.owedToMe.peopleCount === 1
      ? '1 person'
      : `${budget.owedToMe.peopleCount} people`;

  return (
    <Card className="p-0 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        aria-expanded={isExpanded}
        className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-left cursor-pointer"
      >
        <span className="micro-label">Month-end review</span>
        <span className="text-xs font-medium text-[#8A93A6]">
          {isExpanded ? 'Hide' : 'Show'}
        </span>
      </button>

      {isExpanded && (
        <div className="border-t border-white/[0.06] px-4 py-3.5 text-sm leading-relaxed text-[#8A93A6] tabular-nums">
          You spent{' '}
          <span className="font-semibold text-[#F5F7FA]">{spentStr}</span>{' '}
          {budget.hasBudget ? (
            <>
              of <span className="font-semibold text-[#F5F7FA]">{totalStr}</span>
            </>
          ) : (
            <span>({totalStr})</span>
          )}
          .{' '}
          {budget.topCategory ? (
            <>
              Top category:{' '}
              <span className="font-semibold capitalize text-[#F5F7FA]">
                {budget.topCategory}
              </span>
              .{' '}
            </>
          ) : null}
          {budget.owedToMe.total > 0 ? (
            <>
              Owed to you:{' '}
              <span className="font-semibold text-[#3DDC97]">{owedStr}</span> across{' '}
              {peopleLabel}.
            </>
          ) : (
            <>Owed to you: {owedStr}.</>
          )}
        </div>
      )}
    </Card>
  );
}
