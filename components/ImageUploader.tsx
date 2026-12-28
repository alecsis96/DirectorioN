import React, { useState } from 'react';
import type { BusinessImage } from '../lib/businessMedia';
import { updateBusinessImage } from '../lib/businessMediaClient';
import { getResourceLimit, normalizePlan } from '../lib/planPermissions';

export default function ImageUploader({ businessId, images, onChange, plan }:{ businessId: string; images: BusinessImage[]; onChange: (imgs: BusinessImage[]) => void; plan?: string; }){
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const normalizedPlan = normalizePlan(plan);
  const maxImages = getResourceLimit(normalizedPlan, 'galleryPhotos');
  const canUploadImages = maxImages > 0;
  const planLabel =
    normalizedPlan === 'featured' ? 'Destacado' :
    normalizedPlan === 'sponsor' ? 'Patrocinado' :
    'Gratuito';

  const currentCount = images?.length || 0;
  const canAddMore = currentCount < maxImages;

  async function changeGallery(image: File | BusinessImage) {
    setBusy(true);
    setMsg('Actualizando galería…');
    try {
      const result = await updateBusinessImage(businessId, 'gallery', image);
      if (!result.images) throw new Error('No se pudo actualizar la galería.');
      onChange(result.images);
      setMsg(result.cleanupPending ? 'Galería actualizada. Quedó pendiente limpiar el archivo.' : 'Galería actualizada.');
    } catch (error) {
      setMsg(error instanceof Error ? error.message : 'No se pudo actualizar la galería.');
    } finally {
      setBusy(false);
    }
  }

  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file && canAddMore) void changeGallery(file);
  }

  if (!canUploadImages) {
    return (
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-lg p-6 text-center">
        <p className="text-lg font-semibold text-gray-800 mb-2">🖼️ Galería de fotos adicionales</p>
        <p className="text-sm text-gray-600 mb-4">
          Tu plan actual no incluye fotos adicionales en la galería.
        </p>
        <p className="text-xs text-gray-500 mt-4">
          Plan actual: <span className="font-semibold">{planLabel}</span>
        </p>
      </div>
    );
  }
  
  return (
    <div className="space-y-3">
      {/* Contador de fotos según plan */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-gray-700">
            Fotos ({currentCount}/{maxImages})
          </span>
          {normalizedPlan === 'free' && (
            <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-700 rounded-full border border-slate-300">
              Plan Gratuito
            </span>
          )}
          {normalizedPlan === 'featured' && (
            <span className="text-xs px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full border border-amber-300">
              Plan Destacado
            </span>
          )}
          {normalizedPlan === 'sponsor' && (
            <span className="text-xs px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full border border-purple-300">
              Plan Patrocinado
            </span>
          )}
        </div>
        {!canAddMore && (
          <span className="text-xs text-orange-600 font-medium">
            Límite alcanzado
          </span>
        )}
      </div>
      
      <div className="flex flex-col gap-2">
        <input 
          type="file" 
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleFile} 
          disabled={busy || !canAddMore}
          className="text-sm file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 file:cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        />
        {!canAddMore && (
          <p className="text-xs text-orange-600 bg-orange-50 border border-orange-200 rounded-lg p-2">
            ⚠️ Límite de {maxImages} fotos alcanzado para plan {planLabel}
          </p>
        )}
        {msg && (
          <span role="status" className={`text-sm ${msg.includes('✅') ? 'text-green-600' : msg.includes('❌') ? 'text-red-600' : 'text-gray-600'}`}>
            {busy ? 'Procesando...' : msg}
          </span>
        )}
      </div>
      
      {images?.length ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {images.map((img, index) => (
            <div key={img.publicId || `${img.url}:${index}`} className="border rounded-lg p-2 bg-white shadow-sm hover:shadow-md transition-shadow">
              <img src={img.url} className="w-full h-40 object-cover rounded" alt="img" />
              <button 
                type="button" 
                className="mt-2 px-2 py-1 text-xs bg-red-500 text-white rounded w-full hover:bg-red-600 transition-colors disabled:opacity-50" 
                onClick={() => changeGallery(img)}
                disabled={busy}
              >
                Eliminar
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-8 bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg">
          <p className="text-gray-500 text-sm">📷 Sin imágenes aún</p>
          <p className="text-gray-400 text-xs mt-1">Sube hasta {maxImages} fotos de tu negocio</p>
        </div>
      )}
    </div>
  );
}







