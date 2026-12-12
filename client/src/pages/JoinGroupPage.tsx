import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { joinGroupByToken } from '../api/groups';
import { ApiError } from '../api/client';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

const joinRequests = new Map<
  string,
  Promise<{ groupId: string; groupName: string }>
>();

function joinOnce(token: string) {
  const existing = joinRequests.get(token);
  if (existing) return existing;
  const req = joinGroupByToken(token);
  joinRequests.set(token, req);
  return req;
}

export function JoinGroupPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isLoading: authLoading } = useAuth();

  const token = searchParams.get('token')?.trim() || '';
  const redirectTarget = `/join-group?token=${encodeURIComponent(token)}`;

  const [status, setStatus] = useState<'idle' | 'joining' | 'success' | 'error'>(
    () => (token ? 'idle' : 'error')
  );
  const [message, setMessage] = useState<string>(() =>
    token ? '' : 'Missing group invite token.'
  );
  const [joinedGroupId, setJoinedGroupId] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user || !token) return;

    let active = true;
    setStatus('joining');

    joinOnce(token)
      .then((res) => {
        if (!active) return;
        setJoinedGroupId(res.groupId);
        setStatus('success');
        setMessage(`You joined "${res.groupName}".`);
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(
          err instanceof ApiError
            ? err.message
            : 'Could not join this group. Please try again.'
        );
      });

    return () => {
      active = false;
    };
  }, [authLoading, user, token]);

  if (authLoading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#0F1115]">
        <p className="micro-label">Loading...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
        <Card className="space-y-5">
          <div className="space-y-2">
            <span className="micro-label text-[#3DDC97]">Group Invite</span>
            <h1 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">
              Log in to join group
            </h1>
            <p className="text-sm leading-relaxed text-[#8A93A6]">
              Sign in or create a verified account to accept this group invite.
            </p>
          </div>

          <div className="space-y-2.5">
            <Link
              to={`/login?redirect=${encodeURIComponent(redirectTarget)}`}
              className="flex min-h-[44px] w-full items-center justify-center rounded-2xl bg-[#3DDC97] px-4 py-3 text-sm font-semibold text-[#0F1115] transition-transform duration-150 active:scale-[0.97]"
            >
              Log in to join
            </Link>
            <Link
              to={`/register?redirect=${encodeURIComponent(redirectTarget)}`}
              className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-white/[0.08] bg-[#0F1115] px-4 py-3 text-sm font-semibold text-[#F5F7FA] transition-transform duration-150 active:scale-[0.97]"
            >
              Create account
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <Card className="space-y-5">
        <div className="space-y-2">
          <span
            className={`micro-label ${
              status === 'success'
                ? 'text-[#3DDC97]'
                : status === 'error'
                  ? 'text-[#FF6B6B]'
                  : 'text-[#8A93A6]'
            }`}
          >
            {status === 'joining' || status === 'idle'
              ? 'Joining group'
              : status === 'success'
                ? 'Joined'
                : 'Invite error'}
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">
            {status === 'joining' || status === 'idle'
              ? 'Accepting invite...'
              : status === 'success'
                ? 'Welcome to the group'
                : 'Could not join group'}
          </h1>
          <p className="text-sm leading-relaxed text-[#8A93A6]">{message}</p>
        </div>

        {status === 'success' && joinedGroupId && (
          <Button
            onClick={() =>
              navigate(`/groups?groupId=${encodeURIComponent(joinedGroupId)}`, {
                replace: true,
              })
            }
          >
            Open Group
          </Button>
        )}

        {status === 'error' && (
          <Button variant="secondary" onClick={() => navigate('/groups', { replace: true })}>
            Go to Groups
          </Button>
        )}
      </Card>
    </main>
  );
}
