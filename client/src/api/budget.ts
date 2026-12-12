import { apiRequest } from './client';

export interface BudgetSummary {
  month: string;
  periodStart: string;
  periodEnd: string;
  hasBudget: boolean;
  totalAmount: number;
  spentAmount: number;
  remainingAmount: number;
  dailyRate: number;
  runwayDays: number;
  topCategory: string | null;
  owedToMe: {
    total: number;
    peopleCount: number;
  };
}

export function fetchBudget(month?: string): Promise<BudgetSummary> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiRequest<BudgetSummary>(`/budget${qs}`);
}

export function saveBudget(payload: {
  month: string;
  totalAmount: number;
}): Promise<{ budget: { month: string; totalAmount: number } }> {
  return apiRequest<{ budget: { month: string; totalAmount: number } }>('/budget', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
