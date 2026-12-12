import { apiRequest } from './client';

export interface ExpenseItem {
  id: string;
  type: 'expense';
  amount: number;
  category: string;
  date: string;
  note?: string;
  isGroup: boolean;
  groupId?: string;
}

export interface ExpensesResponse {
  expenses: ExpenseItem[];
  categories: string[];
}

export function fetchExpenses(params: {
  month?: string;
  limit?: number;
  includeGroupMyShare?: boolean;
} = {}): Promise<ExpensesResponse> {
  const query = new URLSearchParams();
  if (params.month) query.set('month', params.month);
  if (params.limit) query.set('limit', String(params.limit));
  if (params.includeGroupMyShare) query.set('includeGroupMyShare', 'true');

  const qs = query.toString();
  return apiRequest<ExpensesResponse>(`/expenses${qs ? `?${qs}` : ''}`);
}

export function createExpense(payload: {
  amount: number;
  category: string;
  date: string;
  note?: string;
}): Promise<{ expense: ExpenseItem }> {
  return apiRequest<{ expense: ExpenseItem }>('/expenses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateExpense(
  id: string,
  payload: {
    amount?: number;
    category?: string;
    date?: string;
    note?: string;
  }
): Promise<{ expense: ExpenseItem }> {
  return apiRequest<{ expense: ExpenseItem }>(`/expenses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteExpense(id: string): Promise<{ deletedId: string }> {
  return apiRequest<{ deletedId: string }>(`/expenses/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
