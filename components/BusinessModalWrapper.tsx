'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Business, BusinessPreview, PublicBusiness } from '../types/business';
import { loadPublicBusinesses } from '../lib/publicBusinessLookup';
import BusinessDetailView from './BusinessDetailView';
import { trackBusinessInteraction } from '../lib/telemetry';

type Props = {
  businessPreview: BusinessPreview | Business;
  initialBusiness?: PublicBusiness;
  onClose: () => void;
};

export default function BusinessModalWrapper({ businessPreview, initialBusiness, onClose }: Props) {
  const [fullBusiness, setFullBusiness] = useState<PublicBusiness | null>(initialBusiness ?? null);
  const [isLoading, setIsLoading] = useState(!initialBusiness);
  const [mounted, setMounted] = useState(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);

  // Solo renderizar en el cliente
  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  const businessId = businessPreview.id;

  useEffect(() => {
    if (initialBusiness && initialBusiness.id === businessId) {
      setFullBusiness(initialBusiness);
      setIsLoading(false);
      return;
    }

    setFullBusiness(null);
    setIsLoading(Boolean(businessId));
    if (!businessId) return;

    const controller = new AbortController();
    loadPublicBusinesses([businessId], controller.signal)
      .then(([business]) => {
        if (!controller.signal.aborted) setFullBusiness(business ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFullBusiness(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [businessId, initialBusiness]);

  useEffect(() => {
    if (fullBusiness?.id === businessId && fullBusiness?.category) {
      trackBusinessInteraction('business_viewed', fullBusiness.id, fullBusiness.name, fullBusiness.category);
    }
  }, [fullBusiness, businessId]);

  useEffect(() => {
    // Bloquear scroll del body cuando el modal está abierto
    document.body.style.overflow = 'hidden';
    
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, []); // Solo ejecutar una vez

  // Cerrar con tecla Escape
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  if (!mounted) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[99999] flex items-start md:items-center justify-center bg-black/60 backdrop-blur-sm overflow-y-auto py-4 md:py-0"
      onClick={onClose}
      style={{ isolation: 'isolate' }}
    >
      <div
        className="relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl my-auto overflow-hidden"
        style={{ maxHeight: 'calc(100vh - 2rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button - Posición absoluta sobre el modal */}
        <button
          onClick={onClose}
          className={`absolute top-4 right-4 z-[100000] w-9 h-9 flex items-center justify-center rounded-full bg-gray-400/70 hover:bg-gray-500/80 transition-all shadow-md ${
            isGalleryOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          aria-label="Cerrar"
          disabled={isGalleryOpen}
        >
          <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* Content with scroll */}
        <div className="overflow-y-auto" style={{ maxHeight: 'calc(100vh - 2rem)' }}>
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600" />
            </div>
          ) : fullBusiness && fullBusiness.id === businessId ? (
            <BusinessDetailView business={fullBusiness} onGalleryStateChange={setIsGalleryOpen} />
          ) : (
            <div className="text-center py-20">
              <p className="text-gray-600">No se pudo cargar la información del negocio</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // Renderizar usando portal directamente bajo body
  return createPortal(modalContent, document.body);
}
