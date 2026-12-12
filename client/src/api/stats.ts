import { apiRequest } from './client';

export interface CategoryStat {
  category: string;
  amount: number;
  percent: number;
}

export interface WeeklyHighlight {
  category: string;
  thisWeek: number;
  lastWeek: number;
  changePercent: number | null;
}

export interface StatsResponse {
  month: string;
  periodStart: string;
  periodEnd: string;
  totalSpent: number;
  byCategory: CategoryStat[];
  weeklyHighlight: WeeklyHighlight | null;
}

export function fetchStats(month?: string): Promise<StatsResponse> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiRequest<StatsResponse>(`/stats${qs}`);
}
