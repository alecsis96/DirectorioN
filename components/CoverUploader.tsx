'use client';

import { useState } from 'react';

import { updateBusinessImage } from '../lib/businessMediaClient';

type Props = {
  businessId: string;
  coverUrl: string | null;
  coverPublicId: string | null;
  onChange: (url: string | null, publicId: string | null) => void;
};

export default function CoverUploader({
  businessId,
  coverUrl,
  coverPublicId,
  onChange,
}: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function changeCover(image: File | { url: string; publicId: string }) {
    setError(null);
    setSuccess(null);
    setUploading(true);
    try {
      const result = await updateBusinessImage(businessId, 'cover', image);
      onChange(result.image?.url ?? null, result.image?.publicId ?? null);
      setSuccess(result.cleanupPending ? 'Cambio guardado. Quedó pendiente limpiar el archivo anterior.' : 'Portada actualizada.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudo actualizar la portada.');
    } finally {
      setUploading(false);
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void changeCover(file);
  }

  function handleRemoveCover() {
    if (coverUrl && window.confirm('¿Eliminar la portada?')) {
      void changeCover({ url: coverUrl, publicId: coverPublicId ?? '' });
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-purple-200 bg-gradient-to-br from-purple-50 via-white to-pink-50 p-4 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="w-full lg:max-w-sm">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt="Portada del negocio"
              className="h-40 w-full rounded-2xl border border-purple-200 object-cover shadow-sm sm:h-44"
            />
          ) : (
            <div className="flex h-40 w-full items-center justify-center rounded-2xl border border-dashed border-purple-200 bg-white px-4 text-center text-sm text-gray-500 sm:h-44">
              Sin portada
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <label
              htmlFor="cover-upload"
              className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-purple-700 sm:w-auto"
            >
              {uploading ? 'Subiendo...' : coverUrl ? 'Cambiar portada' : 'Subir portada'}
            </label>
            <input
              id="cover-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={uploading}
              className="hidden"
            />

            {coverUrl && (
              <button
                type="button"
                onClick={handleRemoveCover}
                disabled={uploading}
                className="inline-flex w-full items-center justify-center rounded-xl bg-red-100 px-4 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-200 disabled:opacity-50 sm:w-auto"
              >
                Eliminar portada
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-purple-100 bg-white/80 p-4">
            <p className="text-sm font-semibold text-gray-900">Recomendaciones de imagen</p>
            <p className="mt-2 break-words text-sm leading-relaxed text-gray-600">
              Usa una portada horizontal para que tu negocio se vea mejor en el perfil.
              Recomendado: 1200 x 400 px, proporcion 3:1, máximo 4 MB.
            </p>
            <p className="mt-2 text-xs font-medium uppercase tracking-[0.18em] text-purple-700">
              Formatos permitidos: JPG, PNG y WebP
            </p>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}

          {success && (
            <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              {success}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
