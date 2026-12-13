import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { updateSettings } from '../api/auth';
import { fetchExpenses } from '../api/expenses';
import { ApiError } from '../api/client';
import { exportExpensesCsv } from '../utils/csv';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

const CURRENCY_PRESETS = ['₹', '$', '€', '£'];

export function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const { canInstall, triggerInstall } = useInstallPrompt();
  const navigate = useNavigate();

  const [resetDay, setResetDay] = useState<number>(user?.budgetResetDay ?? 1);
  const [currencySymbol, setCurrencySymbol] = useState<string>(
    user?.currencySymbol ?? '₹'
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setIsSaving(true);

    try {
      await updateSettings({
        budgetResetDay: resetDay,
        currencySymbol: currencySymbol.trim() || '₹',
      });
      await refreshUser();
      setStatusMsg('Settings saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save settings.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleExportCsv() {
    setError(null);
    setIsExporting(true);
    try {
      const { expenses } = await fetchExpenses({
        limit: 500,
        includeGroupMyShare: true,
      });
      exportExpensesCsv(expenses, user?.currencySymbol ?? '₹');
      setStatusMsg(`Exported ${expenses.length} expenses to CSV.`);
    } catch {
      setError('Could not fetch expenses for CSV export.');
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md space-y-4 px-5 pt-6 pb-12">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex min-h-[44px] items-center text-sm font-medium text-[#8A93A6] hover:text-[#F5F7FA] cursor-pointer"
        >
          ← Back
        </button>
        <h1 className="text-base font-semibold text-[#F5F7FA]">Settings</h1>
        <div className="w-12" />
      </header>

      <Card>
        <form onSubmit={handleSaveSettings} className="space-y-5">
          {/* 1. Budget reset day */}
          <div className="space-y-2">
            <label htmlFor="reset-day" className="micro-label block">
              Budget reset day (1st vs custom)
            </label>
            <select
              id="reset-day"
              value={resetDay}
              onChange={(e) => setResetDay(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#0F1115] px-3.5 text-sm text-[#F5F7FA] focus:border-[#3DDC97] focus:outline-none"
            >
              {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                <option key={day} value={day}>
                  {day === 1 ? '1st of every month (default)' : `Day ${day} of every month`}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Currency symbol */}
          <div className="space-y-2">
            <span className="micro-label block">Currency symbol</span>
            <div className="flex gap-2">
              {CURRENCY_PRESETS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setCurrencySymbol(sym)}
                  className={`min-h-[44px] flex-1 rounded-xl text-base font-semibold transition-transform duration-100 active:scale-[0.97] cursor-pointer ${
                    currencySymbol === sym
                      ? 'bg-[#3DDC97] text-[#0F1115]'
                      : 'border border-white/[0.08] bg-[#0F1115] text-[#F5F7FA]'
                  }`}
                >
                  {sym}
                </button>
              ))}
              <input
                type="text"
                aria-label="Custom currency symbol"
                maxLength={4}
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="min-h-[44px] w-16 rounded-xl border border-white/[0.08] bg-[#0F1115] px-2 text-center text-sm text-[#F5F7FA] focus:border-[#3DDC97] focus:outline-none"
              />
            </div>
          </div>

          {statusMsg && <p className="text-sm text-[#3DDC97]">{statusMsg}</p>}
          {error && <p className="text-sm text-[#FF6B6B]">{error}</p>}

          <Button type="submit" disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save settings'}
          </Button>
        </form>
      </Card>

      {/* 3. Client-side CSV Export */}
      <Card className="space-y-3">
        <p className="micro-label">Data export</p>
        <p className="text-sm text-[#8A93A6]">
          Download your personal expenses and your share of group expenses as a CSV file.
        </p>
        <Button variant="secondary" onClick={handleExportCsv} disabled={isExporting}>
          {isExporting ? 'Preparing CSV...' : 'Export CSV'}
        </Button>
      </Card>

      {canInstall && (
        <Button variant="secondary" onClick={() => void triggerInstall()}>
          Install App on Phone
        </Button>
      )}

      <Button
        variant="ghost"
        onClick={() => {
          logout();
          navigate('/login', { replace: true });
        }}
      >
        Log out ({user?.email})
      </Button>
    </main>
  );
}
