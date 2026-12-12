import { apiRequest } from './client';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  budgetResetDay: number;
  currencySymbol: string;
  selfPersonId: string | null;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export function registerUser(payload: RegisterPayload): Promise<{ message: string }> {
  return apiRequest<{ message: string }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyEmailOtp(email: string, otp: string): Promise<{ message: string }> {
  const qs = new URLSearchParams({
    email: email.trim().toLowerCase(),
    token: otp.trim(),
  });
  return apiRequest<{ message: string }>(`/auth/verify-email?${qs.toString()}`);
}

export function loginUser(
  payload: LoginPayload
): Promise<{ token: string; user: AuthUser }> {
  return apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchMe(): Promise<AuthUser> {
  return apiRequest<AuthUser>('/auth/me');
}

export function updateSettings(payload: {
  budgetResetDay?: number;
  currencySymbol?: string;
}): Promise<{ budgetResetDay: number; currencySymbol: string }> {
  return apiRequest<{ budgetResetDay: number; currencySymbol: string }>('/auth/settings', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
