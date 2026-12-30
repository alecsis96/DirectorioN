'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { auth, authPersistenceReady, signInWithGoogle } from '../../firebaseConfig';
import { loginPathFor } from '../../lib/authRedirect';
import { writeSessionCookie } from '../../lib/sessionCookie';

export default function ContinueRegistration({ folio }: { folio: string }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function continueToDraft() {
    setBusy(true);
    setMessage('');
    try {
      await authPersistenceReady;
      await auth.authStateReady?.();
      if (!auth.currentUser) await signInWithGoogle();
      const user = auth.currentUser;
      if (!user) return;

      const token = await user.getIdToken(true);
      const response = await fetch('/api/public-applications/activate-draft', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ folio }),
      });
      const result = await response.json();
      if (result.status === 'ready' && typeof result.businessId === 'string') {
        await writeSessionCookie(token);
        router.replace(`/dashboard/${encodeURIComponent(result.businessId)}`);
      } else if (result.status === 'pending') {
        setMessage('Estamos comprobando si ya existe una ficha. Intenta continuar en un momento.');
      } else if (result.status === 'review') {
        setMessage('Tu solicitud necesita revisión. Te avisaremos por el canal que elegiste.');
      } else {
        setMessage('No pudimos abrir el borrador. Usa una cuenta con el mismo correo de la solicitud.');
      }
    } catch {
      setMessage('No pudimos completar el acceso. Intenta de nuevo o entra con tu cuenta existente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold text-slate-900">Completa tu ficha</h1>
      <p className="text-sm text-slate-700">Entra con el correo con el que registraste el negocio. Tu ficha será privada hasta que se apruebe su publicación.</p>
      <button type="button" onClick={() => void continueToDraft()} disabled={busy}
        className="min-h-11 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white disabled:opacity-50">
        {busy ? 'Comprobando acceso…' : 'Continuar con mi cuenta'}
      </button>
      <Link href={loginPathFor(`/continuar-registro?folio=${folio}`)} className="block text-sm font-semibold text-teal-800">Entrar por correo con una cuenta existente</Link>
      {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
    </main>
  );
}
