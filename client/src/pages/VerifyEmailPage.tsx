import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyEmailOtp } from '../api/auth';
import { ApiError } from '../api/client';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const initialEmail = searchParams.get('email')?.trim() || '';
  const redirect = searchParams.get('redirect')?.trim() || '';

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanedOtp = otp.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setError('Please paste or enter the 6-digit OTP from your email.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await verifyEmailOtp(email, cleanedOtp);
      setSuccessMsg(res.message);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Verification failed. Please check the code and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (successMsg) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
        <Card className="space-y-5">
          <div className="space-y-2">
            <span className="micro-label text-[#3DDC97]">Verified</span>
            <h1 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">
              You are all set
            </h1>
            <p className="text-sm leading-relaxed text-[#8A93A6]">{successMsg}</p>
          </div>

          <Link
            to={
              redirect
                ? `/login?redirect=${encodeURIComponent(redirect)}`
                : '/login'
            }
            className="flex min-h-[44px] w-full items-center justify-center rounded-2xl bg-[#3DDC97] px-4 py-3 text-sm font-semibold text-[#0F1115] transition-transform duration-150 active:scale-[0.97]"
          >
            Continue to Login
          </Link>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 space-y-1">
        <p className="micro-label text-[#3DDC97]">Check your email</p>
        <h1 className="text-3xl font-bold tracking-tight text-[#F5F7FA]">
          Enter verification OTP
        </h1>
        <p className="text-sm text-[#8A93A6]">
          Paste the 6-digit code we sent to your email address to verify your account.
        </p>
      </div>

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="alex@university.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <div className="space-y-2">
            <label htmlFor="otp-input" className="micro-label block">
              6-digit OTP
            </label>
            <input
              id="otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="min-h-[52px] w-full rounded-xl border border-white/[0.08] bg-[#0F1115] px-4 text-center font-mono text-2xl font-bold tracking-[0.28em] text-[#3DDC97] tabular-nums placeholder:text-[#8A93A6]/40 focus:border-[#3DDC97] focus:outline-none"
              autoFocus
              required
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/10 px-3.5 py-2.5 text-sm text-[#FF6B6B]"
            >
              {error}
            </p>
          )}

          <div className="pt-1">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Verifying...' : 'Verify email'}
            </Button>
          </div>
        </form>
      </Card>

      <p className="mt-5 text-center text-sm text-[#8A93A6]">
        Need a new code?{' '}
        <Link
          to="/register"
          className="inline-flex min-h-[44px] items-center font-medium text-[#3DDC97] hover:underline"
        >
          Register again
        </Link>
      </p>
    </main>
  );
}
