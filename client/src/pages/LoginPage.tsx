import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { loginUser } from '../api/auth';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect')?.trim() || '/';
  const { setSession } = useAuth();
  const { canInstall, triggerInstall } = useInstallPrompt();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const { token, user } = await loginUser({
        email: email.trim(),
        password,
      });
      setSession(token, user);
      navigate(redirect.startsWith('/') ? redirect : '/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Could not connect to the server. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 space-y-1">
        <p className="micro-label">Student Budget Tracker</p>
        <h1 className="text-3xl font-bold tracking-tight text-[#F5F7FA]">
          Welcome back
        </h1>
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

          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#FF6B6B]/25 bg-[#FF6B6B]/10 px-3.5 py-2.5 text-sm text-[#FF6B6B] space-y-1.5"
            >
              <p>{error}</p>
              {error.toLowerCase().includes('verify') && (
                <Link
                  to={`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                  className="inline-block font-medium text-[#3DDC97] underline"
                >
                  Paste verification OTP →
                </Link>
              )}
            </div>
          )}

          <div className="pt-1">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Log in'}
            </Button>
          </div>
        </form>
      </Card>

      <p className="mt-5 text-center text-sm text-[#8A93A6]">
        New here?{' '}
        <Link
          to={
            redirect !== '/'
              ? `/register?redirect=${encodeURIComponent(redirect)}`
              : '/register'
          }
          className="inline-flex min-h-[44px] items-center font-medium text-[#3DDC97] hover:underline"
        >
          Create account
        </Link>
      </p>

      {canInstall && (
        <div className="mt-3">
          <Button variant="secondary" onClick={() => void triggerInstall()}>
            Install App on Phone
          </Button>
        </div>
      )}
    </main>
  );
}
