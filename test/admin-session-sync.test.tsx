import { act, render, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  onAuthStateChanged: vi.fn(),
  writeSessionCookie: vi.fn(),
  callback: undefined as undefined | ((user: any) => Promise<void>),
  auth: { currentUser: null as any },
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: mocks.onAuthStateChanged,
}));
vi.mock('../firebaseConfig', () => ({
  auth: mocks.auth,
  authPersistenceReady: Promise.resolve(),
}));
vi.mock('../context/FavoritesContext', () => ({
  FavoritesProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('../lib/sessionCookie', () => ({
  writeSessionCookie: mocks.writeSessionCookie,
}));

import Providers from '../components/Providers';
import { useAuth } from '../hooks/useAuth';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.callback = undefined;
  mocks.auth.currentUser = null;
  mocks.onAuthStateChanged.mockImplementation((_auth, callback) => {
    mocks.callback = callback;
    return () => {};
  });
});

it('forces a fresh Firebase token when restoring a server session', async () => {
  const user = { uid: 'admin-1', getIdToken: vi.fn().mockResolvedValue('fresh-id-token') };
  mocks.auth.currentUser = user;
  mocks.writeSessionCookie.mockResolvedValue({ authenticated: true, isAdmin: true });
  render(<Providers><div /></Providers>);
  await waitFor(() => expect(mocks.callback).toBeTypeOf('function'));
  await mocks.callback!(user);
  expect(user.getIdToken).toHaveBeenCalledWith(true);
  expect(mocks.writeSessionCookie).toHaveBeenCalledWith('fresh-id-token');
});

it('does not erase a newer server session when a local renewal fails', async () => {
  const user = { uid: 'admin-1', getIdToken: vi.fn().mockResolvedValue('old-id-token') };
  mocks.auth.currentUser = user;
  mocks.writeSessionCookie.mockRejectedValue(new Error('renewal failed'));
  render(<Providers><div /></Providers>);
  await waitFor(() => expect(mocks.callback).toBeTypeOf('function'));
  await mocks.callback!(user);
  expect(mocks.writeSessionCookie).toHaveBeenCalledTimes(1);
  expect(mocks.writeSessionCookie).toHaveBeenCalledWith('old-id-token');
});

it('does not restore a server session after logout wins the auth-state race', async () => {
  let resolveToken!: (value: string) => void;
  const user = { uid: 'admin-1', getIdToken: vi.fn(() => new Promise<string>(resolve => { resolveToken = resolve; })) };
  mocks.auth.currentUser = user;
  mocks.writeSessionCookie.mockResolvedValue({ authenticated: false, isAdmin: false });
  render(<Providers><div /></Providers>);
  await waitFor(() => expect(mocks.callback).toBeTypeOf('function'));
  let staleRenewal!: Promise<void>;
  await act(async () => {
    staleRenewal = mocks.callback!(user);
    await Promise.resolve();
  });
  mocks.auth.currentUser = null;
  await act(async () => { await mocks.callback!(null); });
  resolveToken('stale-id-token');
  await act(async () => { await staleRenewal; });
  expect(mocks.writeSessionCookie).toHaveBeenCalledTimes(1);
  expect(mocks.writeSessionCookie).toHaveBeenCalledWith();
});

it('keeps the header session unconfirmed when logout wins a hook renewal race', async () => {
  let resolveToken!: (value: string) => void;
  const user = { uid: 'admin-1', getIdToken: vi.fn(() => new Promise<string>(resolve => { resolveToken = resolve; })) };
  mocks.auth.currentUser = user;
  mocks.writeSessionCookie.mockResolvedValue({ authenticated: false, isAdmin: false });
  const { result } = renderHook(() => useAuth());
  await waitFor(() => expect(mocks.callback).toBeTypeOf('function'));
  let staleRenewal!: Promise<void>;
  await act(async () => {
    staleRenewal = mocks.callback!(user);
    await Promise.resolve();
  });
  mocks.auth.currentUser = null;
  await act(async () => { await mocks.callback!(null); });
  resolveToken('stale-id-token');
  await act(async () => { await staleRenewal; });
  expect(mocks.writeSessionCookie).toHaveBeenCalledTimes(1);
  expect(mocks.writeSessionCookie).toHaveBeenCalledWith(undefined);
  expect(result.current.serverSessionActive).toBe(false);
  expect(result.current.isAdmin).toBe(false);
});
