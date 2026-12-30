'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GoogleAuthProvider, getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, type User } from 'firebase/auth';
import { auth, authPersistenceReady } from '../../firebaseConfig';
import { loginPathFor } from '../../lib/authRedirect';
import { writeSessionCookie } from '../../lib/sessionCookie';

function googleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export default function ContinueRegistration({ folio }: { folio: string }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const returnKey = `yajagon:registro-google:${folio}`;

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    void authPersistenceReady.then(async () => {
      if (!active) return;
      if (sessionStorage.getItem(returnKey)) {
        sessionStorage.removeItem(returnKey);
        await getRedirectResult(auth);
      }
      if (active) {
        unsubscribe = onAuthStateChanged(auth, (currentUser) => {
          setUser(currentUser);
          setChecking(false);
        });
      }
    }).catch(() => {
      if (active) {
        setChecking(false);
        setMessage('No pudimos recuperar tu sesión. Puedes intentar entrar de nuevo.');
      }
    });
    return () => { active = false; unsubscribe(); };
  }, [returnKey]);

  async function openDraft(account: User) {
    const token = await account.getIdToken(true);
    await writeSessionCookie(token);
    const response = await fetch('/api/public-applications/activate-draft', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ folio }),
    });
    if (response.status === 429) {
      setMessage('Espera un momento antes de volver a intentar.');
      return;
    }
    if (!response.ok) throw new Error('DRAFT_ACCESS_FAILED');
    const result = await response.json();
    if (result.status === 'ready' && typeof result.businessId === 'string') {
      router.replace(`/dashboard/${encodeURIComponent(result.businessId)}`);
    } else if (result.status === 'pending') {
      setMessage('Estamos comprobando si ya existe una ficha. Intenta continuar en un momento.');
    } else if (result.status === 'review') {
      setMessage('Tu solicitud necesita revisión. Te avisaremos por el canal que elegiste.');
    } else {
      setMessage('Usa una cuenta con el mismo correo que registraste y asegúrate de que esté verificado.');
    }
  }

  async function continueToDraft(selectGoogle: boolean) {
    setBusy(true);
    setMessage('');
    try {
      if (selectGoogle) {
        const provider = googleProvider();
        try {
          const { user: account } = await signInWithPopup(auth, provider);
          await openDraft(account);
        } catch (error) {
          const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : '';
          if (code === 'auth/popup-blocked') {
            sessionStorage.setItem(returnKey, '1');
            await signInWithRedirect(auth, provider);
          } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
            setMessage('Se cerró la ventana de Google. Puedes volver a intentarlo.');
          } else throw error;
        }
      } else if (auth.currentUser) {
        await openDraft(auth.currentUser);
      } else {
        setMessage('Tu sesión terminó. Entra de nuevo para continuar.');
      }
    } catch {
      setMessage('No pudimos completar el acceso. Si abriste el enlace dentro de otra app, intenta desde Chrome o Safari.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold text-slate-900">Completa tu ficha</h1>
      <p className="text-sm text-slate-700">Usa el mismo correo que registraste. Si es tu primera vez en YajaGon, Google crea tu cuenta al entrar.</p>
      {user?.email && <p className="text-sm text-slate-700">Cuenta actual: <strong>{user.email}</strong></p>}
      <button type="button" onClick={() => void continueToDraft(!user)} disabled={busy || checking}
        className="min-h-11 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white disabled:opacity-50">
        {busy || checking ? 'Comprobando acceso…' : user ? 'Abrir mi borrador' : 'Continuar con Google'}
      </button>
      {user && (
        <button type="button" onClick={() => void continueToDraft(true)} disabled={busy}
          className="block min-h-11 text-sm font-semibold text-teal-800 disabled:opacity-50">Usar otra cuenta de Google</button>
      )}
      <Link href={loginPathFor(`/continuar-registro?folio=${folio}`)} className="block text-sm font-semibold text-teal-800">Entrar por correo con una cuenta existente</Link>
      {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
    </main>
  );
}
