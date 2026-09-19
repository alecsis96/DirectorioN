// components/Providers.tsx
'use client';

import React, { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { FavoritesProvider } from '../context/FavoritesContext';
import { auth, authPersistenceReady } from '../firebaseConfig';
import { writeSessionCookie } from '../lib/sessionCookie';

export default function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    let syncVersion = 0;
    void authPersistenceReady.then(() => {
      if (!active) return;
      unsubscribe = onAuthStateChanged(auth, async (user) => {
        const version = ++syncVersion;
        if (!user) {
          await writeSessionCookie().catch(() => {});
          return;
        }
        try {
          const token = await user.getIdToken(true);
          if (!active || version !== syncVersion || auth.currentUser?.uid !== user.uid) return;
          await writeSessionCookie(token);
        } catch {
          // A failed renewal must never erase a newer server session created by
          // an explicit login flow. Logout is the only user-present path that clears it.
        }
      });
    }).catch(() => {});
    return () => { active = false; unsubscribe(); };
  }, []);

  return (
    <>
      <FavoritesProvider>{children}</FavoritesProvider>
    </>
  );
}
