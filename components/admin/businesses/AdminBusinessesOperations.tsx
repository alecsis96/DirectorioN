'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { auth } from '../../../firebaseConfig';
import { normalizeFacebookPageUrl } from '../../../lib/facebookPublicLink';

import type { AdminBusinessOrigin } from '../../../lib/adminBusinessOrigin';
import { normalizeWhatsAppRecipient } from '../../../lib/adminApplicationContact';

export type AdminBusinessRecord = {
  id: string; name: string; category: string | null; contact?: string | null; description?: string | null;
  Facebook?: string | null; facebookPublicVerified?: boolean;
  location?: string | null; hours?: string | null; businessStatus: string; isActive: boolean;
  adminStatus: string | null; submittedAt: string | null; updatedAt?: string | null; createdAt?: string | null; reviewSubmittedAt?: string | null;
  hasOwner?: boolean; responsiblePhone?: string | null;
  commercialPhone?: string | null; commercialWhatsapp?: string | null;
  origin?: AdminBusinessOrigin; fromMapsSearch?: boolean;
  reviewChangesRequest?: { status: 'pending' | 'resolved'; message: string; requestedAt?: string | null; reviewVersion?: number | null } | null;
};
type Filter = 'in_review' | 'published' | 'draft' | 'paused' | 'all';
const FILTERS: Array<[Filter, string]> = [['in_review', 'En revisión'], ['published', 'Publicados'], ['draft', 'Borradores'], ['paused', 'Pausados'], ['all', 'Todos']];

const ORIGIN_LABELS: Record<AdminBusinessOrigin, string> = {
  imported: 'Importados',
  application: 'Altas solicitadas',
  assisted: 'Altas asistidas',
  unknown: 'Origen sin registrar',
};

function isOrigin(value: string | null): value is AdminBusinessOrigin {
  return value !== null && Object.hasOwn(ORIGIN_LABELS, value);
}

function statusLabel(business: AdminBusinessRecord) {
  if (business.businessStatus === 'in_review') return 'En revisión';
  if (business.businessStatus === 'published') return isPaused(business) ? 'Pausado' : 'Publicado';
  return 'Borrador';
}
function isPaused(business: AdminBusinessRecord) { return business.businessStatus === 'published' && business.isActive === false; }
function dateLabel(value: string | null | undefined) { return value ? new Date(value).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
function activityLabel(business: AdminBusinessRecord) {
  const value = business.updatedAt || business.reviewChangesRequest?.requestedAt || business.reviewSubmittedAt || business.createdAt || business.submittedAt;
  if (!value) return 'Sin actividad registrada';
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
  if (days <= 0) return 'Actualizado hoy';
  if (days === 1) return 'Actualizado ayer';
  if (days < 7) return `Actualizado hace ${days} días`;
  return `Última actividad: ${dateLabel(value)}`;
}
function requestedLabel(value: string | null | undefined) {
  if (!value) return null;
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
  if (days <= 0) return 'Solicitadas hoy';
  if (days === 1) return 'Solicitadas ayer';
  if (days < 7) return `Solicitadas hace ${days} días`;
  return `Solicitadas: ${dateLabel(value)}`;
}
function draftSituation(business: AdminBusinessRecord) {
  if (business.reviewChangesRequest?.status === 'pending') return { label: 'Correcciones pendientes', message: business.reviewChangesRequest.message, requestedAt: business.reviewChangesRequest.requestedAt };
  return business.hasOwner ? { label: 'Pendiente de completar' } : { label: 'Sin propietario' };
}
function whatsappHref(business: AdminBusinessRecord, message: string) {
  const rawPhone = business.contact?.replace(/\D/g, '') || '';
  const phone = rawPhone.length === 10 ? `52${rawPhone}` : rawPhone;
  if (!/^\d{11,15}$/.test(phone)) return null;
  const dashboardUrl = `${typeof window === 'undefined' ? 'https://www.yajagon.com' : window.location.origin}/dashboard/${encodeURIComponent(business.id)}`;
  const text = `Hola, revisamos tu negocio “${business.name}” en YajaGon.\n\nNecesitamos algunos ajustes antes de publicarlo:\n\n“${message}”\n\nPuedes realizar los cambios desde tu panel:\n${dashboardUrl}\n\nCuando termines, guarda los cambios y selecciona “Enviar a revisión”.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
function draftWhatsappHref(business: AdminBusinessRecord) {
  const rawPhone = business.responsiblePhone?.replace(/\D/g, '') || '';
  const phone = rawPhone.length === 10 ? `52${rawPhone}` : rawPhone;
  if (!/^\d{11,15}$/.test(phone)) return null;
  const dashboardUrl = `${typeof window === 'undefined' ? 'https://www.yajagon.com' : window.location.origin}/dashboard/${encodeURIComponent(business.id)}`;
  const corrections = business.reviewChangesRequest?.status === 'pending';
  const text = corrections
    ? `Hola, revisamos tu negocio “${business.name}” en YajaGon.\n\nTodavía están pendientes estos ajustes:\n\n“${business.reviewChangesRequest?.message || ''}”\n\nPuedes corregirlos aquí:\n${dashboardUrl}`
    : `Hola, tu negocio “${business.name}” todavía está en borrador en YajaGon.\n\nCuando termines de completar la información, guarda los cambios y selecciona “Enviar a revisión”.\n\nPuedes continuar aquí:\n${dashboardUrl}`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

function draftPermissionContact(business: AdminBusinessRecord) {
  const whatsapp = normalizeWhatsAppRecipient(business.commercialWhatsapp ?? undefined);
  const phone = normalizeWhatsAppRecipient(business.commercialPhone ?? undefined);
  const recipient = whatsapp || phone;
  if (!recipient) return null;

  const name = business.name.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 140);
  const message = `Hola. Soy del equipo de YajaGon, el directorio local de Yajalón. ¿Estoy en contacto con el equipo de “${name}”? Queremos confirmar sus datos y pedirles autorización para publicar su ficha gratis en el directorio. ¿Podemos revisar la información con ustedes?`;

  return {
    href: `https://wa.me/${recipient}?text=${encodeURIComponent(message)}`,
    label: whatsapp ? 'Pedir autorización por WhatsApp' : 'Intentar WhatsApp',
    callHref: `tel:+${phone || whatsapp}`,
  };
}

export default function AdminBusinessesOperations({ businesses }: { businesses: AdminBusinessRecord[] }) {
  const params = useSearchParams();
  const requested = params?.get('status') ?? null;
  const requestedBusinessId = params?.get('businessId') ?? null;
  const requestedOrigin = params?.get('origin') ?? null;
  const [origin, setOrigin] = useState<AdminBusinessOrigin | 'all'>(
    !requestedBusinessId && isOrigin(requestedOrigin) ? requestedOrigin : 'all',
  );
  const [filter, setFilter] = useState<Filter>(requestedBusinessId ? 'all' : FILTERS.some(([id]) => id === requested) ? requested as Filter : 'in_review');
  const [items, setItems] = useState(businesses);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [changesTarget, setChangesTarget] = useState<AdminBusinessRecord | null>(null);
  const [reviewTarget, setReviewTarget] = useState<AdminBusinessRecord | null>(null);
  const [changesMessage, setChangesMessage] = useState('');
  const [changesError, setChangesError] = useState('');
  const [changesResult, setChangesResult] = useState<{ business: AdminBusinessRecord; email: 'sent' | 'skipped' | 'failed'; whatsapp: string | null } | null>(null);
  const [reminderResult, setReminderResult] = useState<{ business: AdminBusinessRecord; kind: 'draft' | 'corrections'; email: 'sent' | 'skipped' | 'failed'; whatsapp: string | null } | null>(null);
  const businessesByOrigin = useMemo(
    () => origin === 'all' ? items : items.filter((business) => (business.origin ?? 'unknown') === origin),
    [items, origin],
  );
  const counts = useMemo(() => ({
    in_review: businessesByOrigin.filter(business => business.businessStatus === 'in_review').length,
    published: businessesByOrigin.filter(business => business.businessStatus === 'published' && !isPaused(business)).length,
    draft: businessesByOrigin.filter(business => business.businessStatus === 'draft').length,
    paused: businessesByOrigin.filter(isPaused).length, all: businessesByOrigin.length,
  }), [businessesByOrigin]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return businessesByOrigin.filter(business => {
      const matchesState = filter === 'all' || (filter === 'paused' ? isPaused(business) : filter === 'published' ? business.businessStatus === 'published' && !isPaused(business) : business.businessStatus === filter);
      const matchesRequestedBusiness = !requestedBusinessId || business.id === requestedBusinessId;
      return matchesRequestedBusiness && matchesState && (!query || [business.name, business.category, business.contact].some(value => value?.toLowerCase().includes(query)));
    });
  }, [filter, businessesByOrigin, requestedBusinessId, search]);

  async function review(business: AdminBusinessRecord, action: 'approve' | 'request_changes', notes?: string) {
    const user = auth.currentUser;
    if (!user) return alert('La sesión administrativa ya no está disponible.');
    setBusy(business.id);
    try {
      const response = await fetch('/api/admin/review-business', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ businessId: business.id, action, notes }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'No se pudo completar la revisión.');
      setItems(current => current.map(item => item.id === business.id ? { ...item, businessStatus: action === 'approve' ? 'published' : 'draft' } : item));
      setReviewTarget(null);
      if (action === 'request_changes') {
        setChangesTarget(null); setChangesMessage(''); setChangesError('');
        setChangesResult({ business, email: payload?.email?.status === 'sent' ? 'sent' : payload?.email?.status === 'skipped' && payload?.email?.skipReason === 'missing_owner_email' ? 'skipped' : 'failed', whatsapp: whatsappHref(business, notes || '') });
      }
    } catch (error) { alert(error instanceof Error ? error.message : 'No se pudo completar la revisión.'); }
    finally { setBusy(null); }
  }
  function submitChanges() {
    if (!changesTarget) return;
    const message = changesMessage.trim();
    if (!message) { setChangesError('Escribe qué necesita corregir el propietario.'); return; }
    setChangesError(''); void review(changesTarget, 'request_changes', message);
  }
  async function remindDraft(business: AdminBusinessRecord) {
    const user = auth.currentUser;
    if (!user) return alert('La sesión administrativa ya no está disponible.');
    setBusy(business.id);
    try {
      const response = await fetch('/api/admin/business-draft-reminder', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ businessId: business.id, idempotencyKey: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}` }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'No se pudo preparar el recordatorio.');
      setReminderResult({ business, kind: payload.kind === 'corrections' ? 'corrections' : 'draft', email: payload.delivery?.status === 'sent' ? 'sent' : payload.delivery?.status === 'skipped' ? 'skipped' : 'failed', whatsapp: draftWhatsappHref(business) });
    } catch (error) { alert(error instanceof Error ? error.message : 'No se pudo preparar el recordatorio.'); }
    finally { setBusy(null); }
  }
  async function togglePaused(business: AdminBusinessRecord) {
    const user = auth.currentUser;
    if (!user) return alert('La sesión administrativa ya no está disponible.');
    const paused = !business.isActive;
    const reason = paused ? undefined : prompt('Motivo para pausar el negocio', 'Revisión administrativa');
    if (!paused && !reason) return;
    setBusy(business.id);
    try {
      const response = await fetch(paused ? '/api/admin/enable-business' : '/api/admin/disable-business', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ businessId: business.id, reason }) });
      if (!response.ok) throw new Error('No se pudo cambiar la disponibilidad.');
      setItems(current => current.map(item => item.id === business.id ? { ...item, isActive: paused } : item));
    } catch (error) { alert(error instanceof Error ? error.message : 'No se pudo cambiar la disponibilidad.'); }
    finally { setBusy(null); }
  }
  async function setFacebookPublicLink(business: AdminBusinessRecord, verified: boolean) {
    const url = normalizeFacebookPageUrl(business.Facebook);
    if (verified && !url) return alert('El enlace no tiene un formato válido de Facebook.');
    if (verified && !window.confirm(`Abre ${url} sin iniciar sesión y confirma que es la página oficial de ${business.name}, visible públicamente. ¿Ya lo verificaste?`)) return;
    const user = auth.currentUser;
    if (!user) return alert('La sesión administrativa ya no está disponible.');
    setBusy(business.id);
    try {
      const response = await fetch('/api/admin/facebook-public-link', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ businessId: business.id, verified }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'No se pudo actualizar la visibilidad.');
      setItems(current => current.map(item => item.id === business.id ? { ...item, facebookPublicVerified: verified } : item));
    } catch (error) { alert(error instanceof Error ? error.message : 'No se pudo actualizar la visibilidad.'); }
    finally { setBusy(null); }
  }
  const requestChanges = (business: AdminBusinessRecord) => { setReviewTarget(null); setChangesTarget(business); setChangesMessage(''); setChangesError(''); };

  return <div className="space-y-5">
    <header><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Operación</p><h1 className="mt-1 text-2xl font-bold text-gray-900 sm:text-3xl">Negocios</h1><p className="mt-1 text-sm text-gray-600">Revisa, publica y administra negocios ya creados.</p></header>
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar negocios">{FILTERS.map(([id, label]) => <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={`rounded-xl px-3 py-2 text-sm font-semibold ${filter === id ? 'bg-emerald-600 text-white' : 'border bg-white text-gray-700'}`}>{label} <span aria-hidden="true">{counts[id]}</span></button>)}</div>
    <label className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-700">
      Origen
      <select value={origin} onChange={({ target }) => setOrigin(isOrigin(target.value) ? target.value : 'all')}
        className="min-h-11 rounded-xl border border-gray-300 bg-white px-3 text-sm">
        <option value="all">Todos los orígenes</option>
        {Object.entries(ORIGIN_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    <label className="block max-w-xl"><span className="sr-only">Buscar negocios</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar por nombre, categoría o contacto" className="w-full rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100" /></label>
    {filtered.length === 0 ? <p className="rounded-2xl border bg-white p-8 text-center text-gray-500">No hay negocios en esta vista.</p> : <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="hidden grid-cols-[minmax(13rem,2fr)_minmax(9rem,1fr)_minmax(9rem,1fr)_minmax(10rem,1fr)_auto] gap-4 border-b bg-gray-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500 lg:grid"><span>Negocio</span><span>Situación</span><span>Categoría</span><span>Actividad</span><span>Acciones</span></div>
      <div className="divide-y divide-gray-200">{filtered.map(business => { const draft = business.businessStatus === 'draft' ? draftSituation(business) : null;
      const permissionContact = draft && !business.hasOwner ? draftPermissionContact(business) : null;
      const ownerWhatsapp = draft && business.hasOwner ? draftWhatsappHref(business) : null;
      return <article key={business.id} className="p-4 lg:grid lg:grid-cols-[minmax(13rem,2fr)_minmax(9rem,1fr)_minmax(9rem,1fr)_minmax(10rem,1fr)_auto] lg:items-center lg:gap-4">
        <div className="min-w-0">
          <h2 className="font-semibold text-gray-900">{business.name}</h2>
          <p className="mt-1 text-xs font-medium text-slate-600">
            {ORIGIN_LABELS[business.origin ?? 'unknown']}
            {business.origin === 'imported' && business.fromMapsSearch ? ' · Selección de Maps' : ''}
          </p>
          <p className="mt-1 text-xs text-gray-500 lg:hidden">{business.category || 'Sin categoría'} · {activityLabel(business)}</p>
          {draft && (
            <dl className="mt-2 space-y-1 break-words text-sm text-gray-700">
              <div><dt className="inline font-medium">Ubicación </dt><dd className="inline">{business.location || 'Por confirmar'}</dd></div>
              <div><dt className="inline font-medium">Contacto </dt><dd className="inline">{business.contact || 'Por confirmar'}</dd></div>
            </dl>
          )}
        </div>
        <div className="mt-3 lg:mt-0"><span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">{draft?.label || statusLabel(business)}</span>{draft?.requestedAt ? <p className="mt-1 text-xs text-amber-700">{requestedLabel(draft.requestedAt)}</p> : null}</div><p className="mt-3 text-sm text-gray-600 lg:mt-0">{business.category || 'Sin categoría'}</p><p className="mt-1 text-sm text-gray-600 lg:mt-0">{activityLabel(business)}</p>
        <div className="mt-4 flex flex-wrap gap-2 lg:mt-0">
          {business.businessStatus === 'in_review' ? <><button type="button" onClick={() => setReviewTarget(business)} className="rounded-xl border px-3 py-2 text-sm font-semibold">Revisar</button><button disabled={busy === business.id} onClick={() => void review(business, 'approve')} className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Publicar</button><button disabled={busy === business.id} onClick={() => requestChanges(business)} className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-50">Pedir correcciones</button></> : null}
          {draft && <>
            <Link href={`/dashboard/${business.id}`} className="rounded-xl border px-3 py-2 text-sm font-semibold">Administrar</Link>
            {business.hasOwner && (
              <button disabled={busy === business.id} onClick={() => void remindDraft(business)}
                className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800 disabled:opacity-50">
                {business.reviewChangesRequest?.status === 'pending' ? 'Recordar correcciones' : 'Recordar'}
              </button>
            )}
            {ownerWhatsapp && (
              <a href={ownerWhatsapp} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800">Abrir WhatsApp</a>
            )}
            {permissionContact && <>
              <a href={permissionContact.href} target="_blank" rel="noopener noreferrer"
                className="rounded-xl border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800">{permissionContact.label}</a>
              <a href={permissionContact.callHref} className="rounded-xl border px-3 py-2 text-sm font-semibold">Llamar</a>
            </>}
          </>}
          {business.businessStatus === 'published' && !isPaused(business) ? <><Link href={`/negocios/${business.id}`} target="_blank" className="rounded-xl border px-3 py-2 text-sm font-semibold">Ver</Link><Link href={`/dashboard/${business.id}`} className="rounded-xl border px-3 py-2 text-sm font-semibold">Administrar</Link><details className="relative"><summary aria-label="Más acciones" className="cursor-pointer list-none rounded-xl border px-3 py-2 text-sm font-semibold">…</summary><div className="absolute right-0 z-10 mt-1 w-36 rounded-xl border bg-white p-1 shadow-lg"><button disabled={busy === business.id} onClick={() => void togglePaused(business)} className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50">Pausar</button></div></details></> : null}
          {business.businessStatus === 'published' && normalizeFacebookPageUrl(business.Facebook) ? <div className="flex flex-wrap items-center gap-2"><a href={normalizeFacebookPageUrl(business.Facebook)!} target="_blank" rel="noopener noreferrer" className="rounded-xl border px-3 py-2 text-sm font-semibold" aria-label={`Abrir Facebook de ${business.name} para verificarlo`}>Revisar Facebook</a><button type="button" disabled={busy === business.id} onClick={() => void setFacebookPublicLink(business, !business.facebookPublicVerified)} className="rounded-xl border px-3 py-2 text-sm font-semibold disabled:opacity-50">{business.facebookPublicVerified ? 'Ocultar Facebook' : 'Habilitar Facebook público'}</button></div> : null}
          {isPaused(business) ? <><Link href={`/dashboard/${business.id}`} className="rounded-xl border px-3 py-2 text-sm font-semibold">Administrar</Link><button disabled={busy === business.id} onClick={() => void togglePaused(business)} className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Activar</button></> : null}
        </div>
      </article>})}</div>
    </div>}
    {reviewTarget ? <div role="dialog" aria-modal="true" aria-labelledby="review-dialog-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"><div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Vista previa · solo administradores</p><h2 id="review-dialog-title" className="mt-1 text-xl font-bold text-gray-900">{reviewTarget.name}</h2></div><button type="button" onClick={() => setReviewTarget(null)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Cerrar revisión">×</button></div><dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2"><div><dt className="font-semibold text-gray-500">Categoría</dt><dd className="mt-1 text-gray-900">{reviewTarget.category || 'Sin categoría'}</dd></div><div><dt className="font-semibold text-gray-500">Contacto</dt><dd className="mt-1 text-gray-900">{reviewTarget.contact || 'Sin contacto'}</dd></div><div><dt className="font-semibold text-gray-500">Ubicación</dt><dd className="mt-1 text-gray-900">{reviewTarget.location || 'Sin ubicación'}</dd></div><div><dt className="font-semibold text-gray-500">Horarios</dt><dd className="mt-1 text-gray-900">{reviewTarget.hours || 'Sin horarios'}</dd></div><div className="sm:col-span-2"><dt className="font-semibold text-gray-500">Descripción</dt><dd className="mt-1 whitespace-pre-wrap text-gray-900">{reviewTarget.description || 'Sin descripción'}</dd></div></dl><div className="mt-6 flex flex-wrap gap-2"><button disabled={busy === reviewTarget.id} onClick={() => requestChanges(reviewTarget)} className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">Pedir correcciones</button><button disabled={busy === reviewTarget.id} onClick={() => void review(reviewTarget, 'approve')} className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white">Publicar</button></div></div></div> : null}
    {changesTarget ? <div role="dialog" aria-modal="true" aria-labelledby="changes-dialog-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"><div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"><h2 id="changes-dialog-title" className="text-lg font-bold text-gray-900">Pedir correcciones</h2><p className="mt-1 text-sm text-gray-600">Indica claramente qué debe ajustar el propietario de {changesTarget.name}.</p><label htmlFor="changes-message" className="mt-4 block text-sm font-semibold text-gray-800">¿Qué necesita corregir el propietario?</label><textarea id="changes-message" value={changesMessage} onChange={event => setChangesMessage(event.target.value)} maxLength={1000} rows={5} placeholder="Agrega una referencia más clara de ubicación y revisa el horario del sábado." className="mt-2 w-full rounded-xl border border-gray-300 px-3 py-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200" />{changesError ? <p role="alert" className="mt-2 text-sm font-medium text-red-700">{changesError}</p> : null}<div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" disabled={busy === changesTarget.id} onClick={() => setChangesTarget(null)} className="rounded-xl border px-4 py-2.5 text-sm font-semibold">Cancelar</button><button type="button" disabled={busy === changesTarget.id} onClick={submitChanges} className="rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy === changesTarget.id ? 'Enviando…' : 'Enviar correcciones'}</button></div></div></div> : null}
    {changesResult ? <div role="dialog" aria-modal="true" aria-labelledby="changes-result-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"><div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"><h2 id="changes-result-title" className="text-lg font-bold text-gray-900">Correcciones solicitadas</h2><p className="mt-2 text-sm text-gray-700">El negocio volvió a <strong>Borrador</strong>.</p><p className={`mt-2 text-sm font-medium ${changesResult.email === 'sent' ? 'text-emerald-700' : 'text-amber-800'}`}>{changesResult.email === 'sent' ? 'Correo enviado' : changesResult.email === 'skipped' ? 'No encontramos un correo del propietario para notificarle.' : 'No se pudo enviar el correo.'}</p><div className="mt-5 flex flex-wrap justify-end gap-2">{changesResult.whatsapp ? <a href={changesResult.whatsapp} target="_blank" rel="noreferrer" className="rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-emerald-800">Abrir WhatsApp</a> : null}<button type="button" onClick={() => setChangesResult(null)} className="rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white">Cerrar</button></div></div></div> : null}
    {reminderResult ? <div role="dialog" aria-modal="true" aria-labelledby="reminder-result-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"><div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"><h2 id="reminder-result-title" className="text-lg font-bold text-gray-900">Recordatorio preparado</h2><p className="mt-2 text-sm text-gray-700">{reminderResult.kind === 'corrections' ? 'Se reutilizaron las correcciones pendientes.' : 'El negocio sigue en Borrador.'}</p><p className={`mt-2 text-sm font-medium ${reminderResult.email === 'sent' ? 'text-emerald-700' : 'text-amber-800'}`}>{reminderResult.email === 'sent' ? 'Correo enviado' : reminderResult.email === 'skipped' ? 'No encontramos correo del propietario.' : 'No se pudo enviar el correo.'}</p><div className="mt-5 flex flex-wrap justify-end gap-2">{reminderResult.whatsapp ? <a href={reminderResult.whatsapp} target="_blank" rel="noreferrer" className="rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-emerald-800">Abrir WhatsApp</a> : null}<button type="button" onClick={() => setReminderResult(null)} className="rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white">Cerrar</button></div></div></div> : null}
  </div>;
}
