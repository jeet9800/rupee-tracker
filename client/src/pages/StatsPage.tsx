import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchStats, type StatsResponse } from '../api/stats';
import { formatMoney } from '../utils/money';
import { getBudgetPeriodLabel, getCurrentBudgetMonth } from '../utils/dates';
import { Card } from '../components/ui/Card';
import { BottomNav } from '../components/BottomNav';
import { DONUT_COLORS, DonutChart } from '../components/DonutChart';

export function StatsPage() {
  const { user } = useAuth();
  const resetDay = user?.budgetResetDay ?? 1;
  const currency = user?.currencySymbol ?? '₹';
  const activeMonth = getCurrentBudgetMonth(resetDay);

  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    fetchStats(activeMonth)
      .then((res) => {
        if (!active) return;
        setStats(res);
      })
      .catch(() => {
        if (!active) return;
        setError('Could not load stats.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeMonth]);

  const highlight = stats?.weeklyHighlight ?? null;

  function renderWeeklyComparison() {
    if (!highlight) {
      return 'No spending logged in the last 7 days.';
    }

    const amountStr = formatMoney(highlight.thisWeek, currency, {
      compactWhole: true,
    });

    if (highlight.changePercent === null) {
      return `This week: ${highlight.category} ${amountStr} (none last week)`;
    }
    if (highlight.changePercent > 0) {
      return `This week: ${highlight.category} ${amountStr}, up ${highlight.changePercent}% vs last week`;
    }
    if (highlight.changePercent < 0) {
      return `This week: ${highlight.category} ${amountStr}, down ${Math.abs(
        highlight.changePercent
      )}% vs last week`;
    }
    return `This week: ${highlight.category} ${amountStr}, same as last week`;
  }

  return (
    <div className="min-h-dvh bg-[#0F1115] pb-24">
      <main className="mx-auto w-full max-w-md space-y-4 px-5 pt-6">
        <header>
          <p className="micro-label">{getBudgetPeriodLabel(activeMonth, resetDay)}</p>
          <h1 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">
            Stats
          </h1>
        </header>

        {error && (
          <p className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/10 px-3.5 py-2.5 text-sm text-[#FF6B6B]">
            {error}
          </p>
        )}

        {isLoading ? (
          <Card className="py-12 text-center">
            <p className="text-sm text-[#8A93A6]">Loading breakdown...</p>
          </Card>
        ) : !stats || stats.totalSpent === 0 ? (
          <Card className="py-10 text-center space-y-2">
            <p className="text-sm text-[#8A93A6]">
              No expenses recorded in this period yet.
            </p>
            <p className="text-xs text-[#8A93A6]">{renderWeeklyComparison()}</p>
          </Card>
        ) : (
          <>
            {/* Donut Chart Card */}
            <Card className="py-6">
              <DonutChart
                items={stats.byCategory}
                totalSpent={stats.totalSpent}
                currencySymbol={currency}
              />
            </Card>

            {/* Weekly Comparison Line */}
            <Card className="py-3.5">
              <p className="micro-label mb-1">Weekly Pulse</p>
              <p className="text-sm font-medium text-[#F5F7FA] tabular-nums">
                {renderWeeklyComparison()}
              </p>
            </Card>

            {/* Ranked Category List */}
            <section className="space-y-2">
              <h2 className="micro-label">By Category</h2>
              <Card className="divide-y divide-white/[0.06] p-0 overflow-hidden">
                {stats.byCategory.map((item, idx) => (
                  <div
                    key={item.category}
                    style={{ animationDelay: `${Math.min(idx, 10) * 40}ms` }}
                    className="flex min-h-[50px] items-center justify-between gap-3 px-4 py-3 animate-card-in"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length],
                        }}
                      />
                      <span className="truncate text-sm font-medium capitalize text-[#F5F7FA]">
                        {item.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 tabular-nums">
                      <span className="text-xs text-[#8A93A6]">{item.percent}%</span>
                      <span className="text-sm font-semibold text-[#F5F7FA]">
                        {formatMoney(item.amount, currency, { compactWhole: true })}
                      </span>
                    </div>
                  </div>
                ))}
              </Card>
            </section>
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
