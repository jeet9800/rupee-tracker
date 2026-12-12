import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { registerUser } from '../api/auth';
import { ApiError } from '../api/client';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

export function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect')?.trim() || '';

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const trimmedEmail = email.trim().toLowerCase();

    try {
      await registerUser({
        username: username.trim(),
        email: trimmedEmail,
        password,
      });
      const nextParams = new URLSearchParams({ email: trimmedEmail });
      if (redirect) nextParams.set('redirect', redirect);
      navigate(`/verify-email?${nextParams.toString()}`, {
        replace: true,
      });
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
          Create account
        </h1>
      </div>

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Username"
            type="text"
            autoComplete="username"
            placeholder="Alex"
            minLength={2}
            maxLength={40}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />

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
            autoComplete="new-password"
            placeholder="At least 6 characters"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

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
              {isSubmitting ? 'Sending OTP...' : 'Create account'}
            </Button>
          </div>
        </form>
      </Card>

      <p className="mt-5 text-center text-sm text-[#8A93A6]">
        Already verified?{' '}
        <Link
          to="/login"
          className="inline-flex min-h-[44px] items-center font-medium text-[#3DDC97] hover:underline"
        >
          Log in
        </Link>
      </p>
    </main>
  );
}
