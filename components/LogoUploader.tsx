import React, { useState } from 'react';
import { updateBusinessImage } from '../lib/businessMediaClient';

export default function LogoUploader({
  businessId,
  logoUrl,
  logoPublicId,
  onChange,
}: {
  businessId: string;
  logoUrl: string | null;
  logoPublicId: string | null;
  onChange: (url: string | null, publicId: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || !businessId) return;

    setBusy(true);
    setMsg('Subiendo logo…');
    try {
      const { image, cleanupPending } = await updateBusinessImage(businessId, 'logo', file);
      if (!image) throw new Error('No se pudo guardar el logo.');
      onChange(image.url, image.publicId);
      setMsg(cleanupPending ? 'Logo actualizado. Quedó pendiente limpiar el archivo anterior.' : 'Logo actualizado.');
    } catch (error) {
      setMsg(error instanceof Error ? error.message : 'No se pudo guardar el logo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!logoUrl) return;
    setBusy(true);
    setMsg('Eliminando logo…');
    try {
      const { cleanupPending } = await updateBusinessImage(businessId, 'logo', { url: logoUrl, publicId: logoPublicId ?? '' });
      onChange(null, null);
      setMsg(cleanupPending ? 'Logo retirado. Quedó pendiente limpiar el archivo.' : 'Logo eliminado.');
    } catch (error) {
      setMsg(error instanceof Error ? error.message : 'No se pudo retirar el logo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 bg-blue-50 border-2 border-blue-200 rounded-xl p-4">
      <div className="flex items-start gap-4">
        {logoUrl ? (
          <div className="flex-shrink-0">
            <img
              src={logoUrl}
              alt="Logo del negocio"
              className="w-24 h-24 object-cover rounded-lg border-2 border-blue-300"
            />
          </div>
        ) : (
          <div className="flex-shrink-0 w-24 h-24 bg-gray-200 rounded-lg flex items-center justify-center text-gray-400 border-2 border-dashed border-gray-300">
            <span className="text-3xl">🏢</span>
          </div>
        )}

        <div className="flex-1">
          <p className="text-sm font-semibold text-blue-900 mb-2">
            📷 Logo de tu negocio (disponible para todos los planes)
          </p>
          <p className="text-xs text-blue-700 mb-3">
            El logo aparecerá en las tarjetas de la lista principal. Recomendado: imagen cuadrada,
            JPG, PNG o WebP de hasta 4 MB.
          </p>

          <div className="flex gap-2 items-center">
            <label className="cursor-pointer px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed">
              {busy ? 'Subiendo...' : logoUrl ? 'Cambiar logo' : 'Subir logo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFile}
                disabled={busy}
                className="hidden"
              />
            </label>

            {logoUrl && (
              <button
                type="button"
                className="px-3 py-1.5 bg-red-500 text-white text-sm rounded-lg hover:bg-red-600 transition disabled:opacity-50"
                onClick={handleDelete}
                disabled={busy}
              >
                Eliminar
              </button>
            )}
          </div>

          {msg && <p role="status" className="text-xs mt-2">{msg}</p>}
        </div>
      </div>
    </div>
  );
}
