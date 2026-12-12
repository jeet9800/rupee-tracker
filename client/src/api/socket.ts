import { io, type Socket } from 'socket.io-client';
import { getStoredToken } from './client';

function getSocketOrigin(): string {
  const apiBase = (
    import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'
  ).replace(/\/+$/, '');
  return apiBase.endsWith('/api') ? apiBase.slice(0, -4) : apiBase;
}

export function createGroupSocket(): Socket | null {
  const token = getStoredToken();
  if (!token) return null;

  return io(getSocketOrigin(), {
    auth: { token },
    transports: ['websocket', 'polling'],
  });
}
