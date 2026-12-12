import type { ExpenseItem } from '../api/expenses';

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

/**
 * Client-side CSV export built from already-fetched expense records.
 */
export function exportExpensesCsv(
  expenses: ExpenseItem[],
  currencySymbol = '₹',
  filename = 'budget-expenses.csv'
): void {
  const header = ['Date', 'Category', 'Amount', 'Currency', 'Type', 'Note'];
  const rows = expenses.map((item) => {
    const whole = Math.floor(item.amount / 100);
    const frac = String(item.amount % 100).padStart(2, '0');
    return [
      item.date,
      item.category,
      `${whole}.${frac}`,
      currencySymbol,
      item.isGroup ? 'Group (My Share)' : 'Personal',
      item.note || '',
    ].map(escapeCsvCell);
  });

  const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
