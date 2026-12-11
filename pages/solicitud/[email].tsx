import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth, signInWithGoogle } from '../../firebaseConfig';
import { presentApplicationStatus } from '../../lib/applicationStatusPresentation';

interface Application {
  id: string;
  businessName: string;
  status: string;
  createdAt: any;
  type: 'application';
  businessStatus?: string;
  applicationStatus?: string;
  informationRequest?: { status?: string; message?: string } | null;
  rejectionReason?: string;
  adminNotes?: string;
  isPublishReady?: boolean;
}

interface Business {
  id: string;
  businessName: string;
  status: string;
  createdAt: any;
  type: 'business';
  businessStatus?: string;
  applicationStatus?: string;
  informationRequest?: { status?: string; message?: string } | null;
  rejectionReason?: string;
  adminNotes?: string;
  isPublishReady?: boolean;
}

type Item = Application | Business;

export default function SolicitudPorEmail() {
  const router = useRouter();
  const { email } = router.query;
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [signInError, setSignInError] = useState('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setToken(null);
        setAccountEmail(null);
        setAuthChecked(true);
        setLoading(false);
        return;
      }
      try {
        const idToken = await user.getIdToken(true);
        setAccountEmail(user.email?.toLowerCase() || null);
        setToken(idToken);
      } catch {
        setToken(null);
      } finally {
        setAuthChecked(true);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!email || typeof email !== 'string') return;
    if (!authChecked) return;
    if (!token) {
      setLoading(false);
      setError('Inicia sesión con la cuenta usada para registrar tu negocio.');
      return;
    }
    if (!accountEmail || accountEmail !== email.trim().toLowerCase()) {
      setLoading(false);
      setError('Esta solicitud no corresponde a la cuenta activa. Vuelve a Mis solicitudes e inicia sesión con la cuenta de registro.');
      return;
    }

    const fetchData = async () => {
      try {
        setLoading(true);
        setError('');
        
        const response = await fetch(`/api/solicitud/${encodeURIComponent(email)}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        
        if (!response.ok) {
          throw new Error('Error al buscar solicitudes');
        }

        const data = await response.json();
        // Convertir las fechas ISO string a objetos Date
        const items = data.items.map((item: any) => ({
          ...item,
          createdAt: item.createdAt ? new Date(item.createdAt) : null
        }));
        
        setItems(items);
        
      } catch {
        setError('No pudimos cargar tus solicitudes. Intenta de nuevo más tarde.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [email, authChecked, token, accountEmail]);

  const handleSignIn = async () => {
    setSignInError('');
    try {
      await signInWithGoogle();
    } catch {
      setSignInError('No se pudo iniciar sesión. Intenta de nuevo.');
    }
  };

  const handleChangeAccount = async () => {
    await signOut(auth);
    router.replace('/mis-solicitudes');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-12 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Buscando tus solicitudes...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-lg p-8 mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Estado de tus solicitudes
          </h1>
          <p className="text-gray-600">{accountEmail ? `Cuenta activa: ${accountEmail}` : 'La consulta requiere una sesión autenticada.'}</p>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-6 rounded">
            <p className="text-red-700">{error}</p>
            {!token && (
              <button type="button" onClick={handleSignIn} className="mt-3 rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">
                Iniciar sesión
              </button>
            )}
            {token && accountEmail && accountEmail !== (typeof email === 'string' ? email.trim().toLowerCase() : '') && (
              <button type="button" onClick={handleChangeAccount} className="mt-3 rounded border border-gray-400 px-4 py-2 font-semibold text-gray-800 hover:bg-gray-100">
                Cambiar de cuenta
              </button>
            )}
            {signInError && <p role="alert" className="mt-2 text-sm text-red-700">{signInError}</p>}
          </div>
        )}

        {/* No results */}
        {!error && items.length === 0 && (
          <div className="bg-white rounded-lg shadow-lg p-12 text-center">
            <div className="text-6xl mb-4">🔍</div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              No encontramos solicitudes
            </h2>
            <p className="text-gray-600 mb-6">
              No hay solicitudes vinculadas a la cuenta <span className="font-semibold">{accountEmail}</span>
            </p>
            <Link
              href="/para-negocios"
              className="inline-block bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition"
            >
              Registrar mi negocio
            </Link>
          </div>
        )}

        {/* Results */}
        {items.length > 0 && (
          <div className="space-y-6">
            {items.map((item) => {
              const statusInfo = presentApplicationStatus(item);
              const showDashboardButton = item.type === 'business' && statusInfo.nextStep;

              return (
                <div
                  key={`${item.type}-${item.id}`}
                  className="bg-white rounded-lg shadow-lg overflow-hidden"
                >
                  <div className={`border-l-4 p-6 ${statusInfo.tone === 'success' ? 'border-green-500 bg-green-50' : statusInfo.tone === 'warning' ? 'border-amber-500 bg-amber-50' : statusInfo.tone === 'error' ? 'border-red-500 bg-red-50' : statusInfo.tone === 'info' ? 'border-blue-500 bg-blue-50' : 'border-gray-400 bg-gray-50'}`}>
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <span aria-hidden="true" className="text-2xl">{statusInfo.tone === 'success' ? '✓' : statusInfo.tone === 'warning' ? '!' : statusInfo.tone === 'error' ? '×' : statusInfo.tone === 'info' ? '…' : '•'}</span>
                          <h3 className="text-xl font-bold text-gray-900">
                            {item.businessName}
                          </h3>
                        </div>
                        <p className="text-sm text-gray-600 mb-1">
                          {item.type === 'application' ? 'Solicitud inicial' : 'Negocio'}
                        </p>
                        <span className="inline-block rounded-full border border-current px-3 py-1 text-sm font-semibold">
                          {statusInfo.label}
                        </span>
                      </div>
                      {item.createdAt && (
                        <div className="text-right text-sm text-gray-500">
                          {new Date(item.createdAt).toLocaleDateString('es-ES', {
                            day: '2-digit',
                            month: 'long',
                            year: 'numeric'
                          })}
                        </div>
                      )}
                    </div>

                    {statusInfo.description && (
                      <p className="mb-4 text-gray-700">{statusInfo.description}</p>
                    )}

                    {showDashboardButton && (
                      <Link
                        href={`/dashboard/${item.id}`}
                        className="inline-block rounded-lg bg-blue-600 px-6 py-2 font-semibold text-white transition hover:bg-blue-700"
                      >
                        {statusInfo.nextStep}
                      </Link>
                    )}

                    {item.type === 'business' && statusInfo.label === 'Publicado' && (
                      <Link
                        href={`/negocios/${item.id}`}
                        className="inline-block rounded-lg bg-green-600 px-6 py-2 font-semibold text-white transition hover:bg-green-700"
                      >
                        Ver mi negocio publicado
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer */}
        <div className="mt-8 bg-white rounded-lg shadow p-6 text-center">
          <p className="text-gray-600 mb-4">
            ¿Necesitas ayuda o tienes preguntas?
          </p>
          <Link
            href="/"
            className="text-blue-600 hover:text-blue-700 font-semibold"
          >
            Volver al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}
