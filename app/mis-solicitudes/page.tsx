'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authPersistenceReady, signInWithGoogle } from '../../firebaseConfig';

export default function MisSolicitudesPage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    void authPersistenceReady.then(() => {
      if (active) {
        unsubscribe = onAuthStateChanged(auth, (currentUser) => {
          setUser(currentUser);
          setAuthChecked(true);
        });
      }
    }).catch(() => {
      if (active) {
        setError('No se pudo comprobar tu sesión. Intenta de nuevo.');
        setAuthChecked(true);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleContinue = () => {
    if (!user?.email) {
      setError('Esta cuenta no tiene un correo vinculado. Inicia sesión con la cuenta usada para registrar tu negocio.');
      return;
    }
    router.push(`/solicitud/${encodeURIComponent(user.email.toLowerCase())}`);
  };

  const handleSignIn = async () => {
    setError('');
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch {
      setError('No se pudo iniciar sesión. Intenta de nuevo.');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-12 px-4 pb-24 md:pb-12">
      <div className="mx-auto max-w-md">
        <div className="mb-8 text-center">
          <Link href="/" className="mb-4 inline-block">
            <span className="text-4xl">🏪</span>
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">Buscar mis solicitudes</h1>
          <p className="mt-2 text-gray-600">Inicia sesión con la cuenta que usaste para registrar tu negocio.</p>
        </div>

        <div className="rounded-lg bg-white p-8 shadow-lg">
          <div className="space-y-4">
            <p className="rounded-lg border border-blue-100 bg-blue-50 p-4 text-sm text-gray-700">
              El folio confirma que recibimos tu solicitud; no permite consultar su estado. La consulta está protegida por tu sesión.
            </p>
            {!authChecked ? (
              <p role="status" className="text-center text-sm text-gray-600">Comprobando sesión…</p>
            ) : user ? (
              <>
                <p className="text-sm text-gray-700">
                  Cuenta activa: <span className="font-semibold">{user.email || 'sin correo vinculado'}</span>
                </p>
                <button
                  type="button"
                  onClick={handleContinue}
                  className="w-full rounded-lg bg-blue-600 px-6 py-3 text-lg font-semibold text-white transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  Consultar mis solicitudes
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="w-full rounded-lg bg-blue-600 px-6 py-3 text-lg font-semibold text-white transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-wait disabled:opacity-60"
              >
                {signingIn ? 'Abriendo inicio de sesión…' : 'Iniciar sesión'}
              </button>
            )}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          </div>

          <div className="mt-6 border-t border-gray-200 pt-6">
            <h3 className="mb-3 font-semibold text-gray-900">¿Qué puedo hacer aquí?</h3>
            <ul className="space-y-2 text-sm text-gray-600">
              {[
                'Ver el estado de tus solicitudes (En revisión, Aprobada, Rechazada)',
                'Acceder al dashboard si tu solicitud fue aprobada',
                'Completar los datos de tu negocio',
                'Ver tus negocios publicados',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-0.5 text-blue-600">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-6 text-center">
          <p className="text-gray-600">¿Aún no registraste tu negocio?</p>
          <Link href="/para-negocios" className="font-semibold text-blue-600 hover:text-blue-700">
            Registrar ahora →
          </Link>
        </div>

        <div className="mt-8 rounded-lg bg-blue-50 p-6">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-gray-900">
            <span>💡</span>
            <span>Consejo</span>
          </h3>
          <p className="text-sm text-gray-600">
            Cuando vuelvas, inicia sesión con la cuenta vinculada a tu solicitud. El folio solo confirma su recepción.
          </p>
        </div>
      </div>
    </div>
  );
}
