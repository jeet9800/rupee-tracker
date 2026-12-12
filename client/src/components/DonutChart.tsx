import type { CategoryStat } from '../api/stats';
import { formatMoney } from '../utils/money';

// Single accent green for top category; grayscale ramp for the rest
export const DONUT_COLORS = [
  '#3DDC97',
  '#F5F7FA',
  '#8A93A6',
  '#555D70',
  '#3A404E',
  '#272C36',
];

interface DonutChartProps {
  items: CategoryStat[];
  totalSpent: number;
  currencySymbol: string;
}

export function DonutChart({
  items,
  totalSpent,
  currencySymbol,
}: DonutChartProps) {
  const size = 180;
  const strokeWidth = 20;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeLength = 0;

  return (
    <div className="relative mx-auto flex h-[180px] w-[180px] items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        role="img"
        aria-label="Spending by category donut chart"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={strokeWidth}
        />

        {totalSpent > 0 &&
          items.map((item, idx) => {
            const segmentLength = (item.amount / totalSpent) * circumference;
            const dashArray = `${segmentLength} ${circumference - segmentLength}`;
            const dashOffset = -cumulativeLength;
            cumulativeLength += segmentLength;
            const color = DONUT_COLORS[idx % DONUT_COLORS.length];

            return (
              <circle
                key={item.category}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeDasharray={dashArray}
                strokeDashoffset={dashOffset}
                strokeLinecap="butt"
              />
            );
          })}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        <span className="micro-label">Spent</span>
        <span className="mt-1 tabular-nums text-xl font-bold tracking-tight text-[#F5F7FA]">
          {formatMoney(totalSpent, currencySymbol, { compactWhole: true })}
        </span>
      </div>
    </div>
  );
}
