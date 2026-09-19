import { SESSION_SYNC_HEADER } from './sessionConfig';

export type ServerSessionState = { authenticated: boolean; isAdmin: boolean };

export class ServerSessionSyncError extends Error {
  readonly code?: string;
  readonly status: number;

  constructor(status: number, code?: string) {
    super(code || 'SERVER_SESSION_SYNC_FAILED');
    this.name = 'ServerSessionSyncError';
    this.status = status;
    this.code = code;
  }
}

/** Exchange a current Firebase ID token for an HttpOnly server session, or clear it. */
export async function writeSessionCookie(token?: string): Promise<ServerSessionState> {
  const response = await fetch('/api/auth/session', {
    method: token ? 'POST' : 'DELETE',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      [SESSION_SYNC_HEADER]: '1',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  let body: Partial<ServerSessionState> & { code?: string } = {};
  try {
    body = await response.json();
  } catch {
    // The status still distinguishes a rejected renewal from a transport failure.
  }
  if (!response.ok) throw new ServerSessionSyncError(response.status, body.code);
  return { authenticated: body.authenticated === true, isAdmin: body.isAdmin === true };
}
