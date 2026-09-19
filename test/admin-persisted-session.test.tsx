import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(), refresh: vi.fn(), writeSession: vi.fn(),
  persistedUser: { email: 'admin@example.test', getIdToken: vi.fn().mockResolvedValue('persisted-id-token') },
}));

vi.mock('firebase/auth', () => ({
  isSignInWithEmailLink: () => false,
  signInWithEmailLink: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
}));
vi.mock('../firebaseConfig', () => ({
  auth: { currentUser: mocks.persistedUser, authStateReady: () => Promise.resolve() },
  authPersistenceReady: Promise.resolve(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }) }));
vi.mock('../lib/sessionCookie', () => ({ writeSessionCookie: mocks.writeSession }));

import EmailLinkLogin from '../components/EmailLinkLogin';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false }), { status: 404 })));
  mocks.persistedUser.getIdToken.mockResolvedValue('persisted-id-token');
});

it('reuses a persisted Firebase user to restore the server cookie before continuing to /admin', async () => {
  mocks.writeSession.mockResolvedValue({ authenticated: true, isAdmin: true });
  render(<EmailLinkLogin nextPath="/admin" />);
  await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/admin'));
  expect(mocks.persistedUser.getIdToken).toHaveBeenCalledWith(true);
  expect(mocks.writeSession).toHaveBeenCalledWith('persisted-id-token');
  expect(mocks.writeSession.mock.invocationCallOrder[0]).toBeLessThan(mocks.replace.mock.invocationCallOrder[0]);
});

it('requires confirmation, keeps the local email, and preserves /admin when renewal needs a recent login', async () => {
  mocks.writeSession.mockRejectedValue({ code: 'RECENT_LOGIN_REQUIRED' });
  render(<EmailLinkLogin nextPath="/admin" />);
  expect(await screen.findByRole('heading', { name: 'Confirma tu acceso' })).toBeInTheDocument();
  expect(screen.getByText('admin@example.test')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Recibir enlace para entrar' })).toBeInTheDocument();
  expect(mocks.replace).not.toHaveBeenCalled();
  expect(mocks.persistedUser.getIdToken).toHaveBeenCalledWith(true);
});

it('does not give a locally persisted non-admin access to /admin', async () => {
  mocks.writeSession.mockResolvedValue({ authenticated: true, isAdmin: false });
  render(<EmailLinkLogin nextPath="/admin" />);
  await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/acceso-no-autorizado'));
});
