import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import ContinueRegistration from '../app/continuar-registro/ContinueRegistration';

const mocks = vi.hoisted(() => ({
  choose: vi.fn(),
  replace: vi.fn(),
  session: vi.fn(),
  account: { email: 'owner@example.test', getIdToken: async () => 'test-id-token' },
}));
vi.mock('../firebaseConfig', () => ({ auth: { currentUser: null }, authPersistenceReady: Promise.resolve() }));
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class { setCustomParameters() {} },
  onAuthStateChanged: (_: unknown, handle: (user: null) => void) => { handle(null); return () => {}; },
  getRedirectResult: vi.fn(),
  signInWithRedirect: vi.fn(),
  signInWithPopup: mocks.choose,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock('../lib/sessionCookie', () => ({ writeSessionCookie: mocks.session }));

it('uses the Google account session to activate the private draft', async () => {
  const user = userEvent.setup();
  mocks.choose.mockResolvedValue({ user: mocks.account });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: 'ready', businessId: 'draft-1' })));
  try {
    render(<ContinueRegistration folio="YJG-2026-A23456789B" />);
    await user.click(await screen.findByRole('button', { name: 'Continuar con Google' }));
    expect(mocks.choose).toHaveBeenCalledOnce();
    expect(mocks.session).toHaveBeenCalledWith('test-id-token');
    expect(fetch).toHaveBeenCalledWith('/api/public-applications/activate-draft', expect.objectContaining({
      method: 'POST', headers: expect.objectContaining({ Authorization: 'Bearer test-id-token' }),
    }));
    expect(mocks.replace).toHaveBeenCalledWith('/dashboard/draft-1');
  } finally {
    vi.unstubAllGlobals();
  }
});
