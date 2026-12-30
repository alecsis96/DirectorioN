'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { approveApplicationV2 } from '../../../app/actions/adminBusinessActions';
import { auth } from '../../../firebaseConfig';
import { normalizeWhatsAppRecipient } from '../../../lib/adminApplicationContact';

type InformationRequest = { message: string; requestedAt: string | null; status: 'pending'; version?: number };
export type AdminApplicationRecord = {
  id: string; name: string; category: string | null; status: string; schemaVersion: number; createdAt: string | null;
  ownerName?: string | null; ownerEmail?: string | null; ownerPhone?: string | null; whatsapp?: string | null;
  whatsappUpdatePhone?: string | null; invitationDelivered?: boolean;
  description?: string | null; businessId?: string | null; rejectionReason?: string | null;
  informationRequest?: InformationRequest | null; duplicateSignal?: string | null;
};
type Filter = 'new' | 'needs_info' | 'approved' | 'rejected' | 'all';
type Delivery = { status: 'sent' | 'skipped' | 'failed'; skipReason?: string };
const PENDING_FILTERS: Array<[Filter, string]> = [['new', 'Nuevas'], ['needs_info', 'Necesita información']];
const HISTORY_FILTERS: Array<[Filter, string]> = [['approved', 'Aprobadas'], ['rejected', 'Rechazadas'], ['all', 'Todas']];
const isNew = (status: string) => ['submitted', 'pending', 'solicitud'].includes(status);
const labelFor = (status: string) => isNew(status) ? 'Nueva' : status === 'needs_info' ? 'Necesita información' : status === 'approved' ? 'Aprobada' : 'Rechazada';
const dateLabel = (value: string | null | undefined) => value ? new Date(value).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
function whatsappHref(application: AdminApplicationRecord, message?: string) {
  const recipient = application.whatsappUpdatePhone ||
    (application.schemaVersion !== 2 && message ? application.whatsapp || application.ownerPhone : null);
  const phone = normalizeWhatsAppRecipient(recipient ?? undefined);
  if (!phone) return null;
  const name = application.name.replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, 140);
  const text = message
    ? `Hola, somos de YajaGon. Para continuar con la solicitud de “${name}” necesitamos lo siguiente: ${message} Puedes responder por aquí.`
    : application.invitationDelivered
      ? `Hola, somos de YajaGon. Aprobamos la solicitud de “${name}”. Te enviamos un enlace a tu correo para que puedas entrar y completar tu ficha gratis. Si necesitas ayuda, responde por aquí.`
      : `Hola, somos de YajaGon. Aprobamos la solicitud de “${name}”. Si todavía no recibiste el enlace de acceso en tu correo, responde por aquí y te ayudamos.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export default function AdminApplicationsOperations({ applications }: { applications: AdminApplicationRecord[] }) {
  const requested = useSearchParams()?.get('status') || null;
  const [filter, setFilter] = useState<Filter>(['new', 'needs_info', 'approved', 'rejected', 'all'].includes(requested || '') ? requested as Filter : 'new');
  const [items, setItems] = useState(applications);
  const [busy, setBusy] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminApplicationRecord | null>(null);
  const [requestTarget, setRequestTarget] = useState<AdminApplicationRecord | null>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [requestError, setRequestError] = useState('');
  const [result, setResult] = useState<{ application: AdminApplicationRecord; delivery: Delivery; message: string; whatsapp: string | null } | null>(null);
  const counts = useMemo(() => ({
    new: items.filter(item => isNew(item.status)).length,
    needs_info: items.filter(item => item.status === 'needs_info').length,
    approved: items.filter(item => item.status === 'approved').length,
    rejected: items.filter(item => item.status === 'rejected').length,
    all: items.length,
  }), [items]);
  const filtered = useMemo(() => items.filter(item => filter === 'all' || (filter === 'new' ? isNew(item.status) : item.status === filter)), [filter, items]);

  async function token() {
    const user = auth.currentUser;
    if (!user) throw new Error('La sesión administrativa ya no está disponible.');
    return user.getIdToken();
  }
  async function update(application: AdminApplicationRecord, action: 'approve' | 'reject') {
    setBusy(application.id);
    try {
      const idToken = await token();
      if (action === 'approve' && application.schemaVersion === 2) {
        const approval = await approveApplicationV2(application.id, idToken);
        const approved = { ...application, status: 'approved', businessId: approval.businessId,
          invitationDelivered: approval.invitationStatus === 'delivered' };
        setItems(current => current.map(item => item.id === application.id ? approved : item));
        setFilter('approved');
        return;
      } else {
        const response = await fetch('/api/admin/inbox-action', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ itemId: application.id, businessId: application.id, action, type: 'application' }) });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.error || 'No se pudo actualizar la solicitud.');
      }
      setItems(current => current.map(item => item.id === application.id ? { ...item, status: action === 'approve' ? 'approved' : 'rejected' } : item));
    } catch (error) { alert(error instanceof Error ? error.message : 'No se pudo actualizar la solicitud.'); }
    finally { setBusy(null); }
  }
  function openInformationRequest(application: AdminApplicationRecord) {
    setRequestTarget(application); setRequestMessage(''); setRequestError('');
  }
  async function sendInformationRequest(application: AdminApplicationRecord, action: 'request' | 'remind') {
    const message = action === 'request' ? requestMessage.trim() : application.informationRequest?.message?.trim() || '';
    if (!message) { setRequestError('Escribe qué información necesita el solicitante.'); return; }
    setBusy(application.id);
    try {
      const response = await fetch('/api/admin/application-information-request', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ applicationId: application.id, action, ...(action === 'request' ? { message } : {}), idempotencyKey: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}` }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'No se pudo solicitar la información.');
      const informationRequest: InformationRequest = { message: payload.informationRequest.message, requestedAt: payload.informationRequest.requestedAt || new Date().toISOString(), status: 'pending', version: payload.informationRequest.version };
      const changed = { ...application, status: 'needs_info', informationRequest };
      setItems(current => current.map(item => item.id === application.id ? changed : item));
      setDetail(current => current?.id === application.id ? changed : current);
      setRequestTarget(null); setRequestMessage(''); setRequestError('');
      setResult({ application: changed, delivery: payload.delivery, message, whatsapp: whatsappHref(changed, message) });
    } catch (error) { setRequestError(error instanceof Error ? error.message : 'No se pudo solicitar la información.'); }
    finally { setBusy(null); }
  }
  const tabs = (options: Array<[Filter, string]>) => <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar solicitudes">{options.map(([id, label]) => <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={`rounded-xl px-3 py-2 text-sm font-semibold ${filter === id ? 'bg-emerald-600 text-white' : 'border bg-white text-gray-700'}`}>{label} <span aria-hidden="true">{counts[id]}</span></button>)}</div>;

  return <div className="space-y-5">
    <header><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Operación</p><h1 className="mt-1 text-2xl font-bold text-gray-900 sm:text-3xl">Solicitudes</h1><p className="mt-1 text-sm text-gray-600">Decide qué solicitudes iniciales pasan a convertirse en negocio.</p></header>
    <section aria-label="Solicitudes por atender" className="space-y-2"><h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Por atender</h2>{tabs(PENDING_FILTERS)}</section>
    <section aria-label="Historial de solicitudes" className="space-y-2"><h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Historial</h2>{tabs(HISTORY_FILTERS)}</section>
    {filtered.length === 0 ? <p className="rounded-2xl border bg-white p-8 text-center text-gray-500">No hay solicitudes en esta vista.</p> : <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="hidden grid-cols-[minmax(13rem,2fr)_minmax(9rem,1fr)_minmax(9rem,1fr)_auto] gap-4 border-b bg-gray-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500 lg:grid"><span>Solicitud</span><span>Responsable</span><span>Estado</span><span>Acciones</span></div>
      <div className="divide-y divide-gray-200">{filtered.map(application => {
        const approvalWhatsapp = application.status === 'approved' ? whatsappHref(application) : null;
        return <article key={application.id} className="p-4 lg:grid lg:grid-cols-[minmax(13rem,2fr)_minmax(9rem,1fr)_minmax(9rem,1fr)_auto] lg:items-center lg:gap-4"><div><h2 className="font-semibold text-gray-900">{application.name}</h2><p className="mt-1 text-xs text-gray-500">{application.category || 'Sin categoría'} · {dateLabel(application.createdAt)}</p>{application.status === 'needs_info' && application.informationRequest?.message ? <p className="mt-2 line-clamp-2 text-sm text-amber-800">“{application.informationRequest.message}”</p> : null}</div><div className="mt-3 text-sm text-gray-700 lg:mt-0"><p>{application.ownerName || 'Sin responsable'}</p><p className="truncate text-xs text-gray-500">{application.ownerEmail || application.ownerPhone || 'Sin contacto'}</p>{application.whatsappUpdatePhone && <p className="text-xs text-gray-600">Avisos por WhatsApp: {application.whatsappUpdatePhone}</p>}</div><div className="mt-3 lg:mt-0"><span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">{labelFor(application.status)}</span></div><div className="mt-4 flex flex-wrap gap-2 lg:mt-0"><button type="button" onClick={() => setDetail(application)} className="rounded-xl border px-3 py-2 text-sm font-semibold">Ver solicitud</button>{isNew(application.status) ? <><button disabled={busy === application.id} onClick={() => void update(application, 'approve')} className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Aprobar solicitud</button><button disabled={busy === application.id} onClick={() => openInformationRequest(application)} className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800 disabled:opacity-50">Pedir información</button><button disabled={busy === application.id} onClick={() => void update(application, 'reject')} className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50">Rechazar</button></> : null}{application.status === 'needs_info' && application.informationRequest?.status === 'pending' ? <><button disabled={busy === application.id} onClick={() => void sendInformationRequest(application, 'remind')} className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800 disabled:opacity-50">Recordar</button>{whatsappHref(application, application.informationRequest.message) ? <a href={whatsappHref(application, application.informationRequest.message)!} target="_blank" rel="noreferrer" className="rounded-xl border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800">WhatsApp</a> : null}</> : null}{application.status === 'approved' && application.businessId ? <Link href={`/admin/businesses?businessId=${encodeURIComponent(application.businessId)}`} className="rounded-xl border px-3 py-2 text-sm font-semibold">Ver negocio</Link> : null}
        {approvalWhatsapp && <a href={approvalWhatsapp} target="_blank" rel="noopener noreferrer"
          className="rounded-xl border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800">Avisar por WhatsApp</a>}
        </div></article>})}</div>
    </div>}
    {detail ? <div role="dialog" aria-modal="true" aria-labelledby="application-detail-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"><div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Solicitud</p><h2 id="application-detail-title" className="mt-1 text-xl font-bold text-gray-900">{detail.name}</h2></div><button type="button" onClick={() => setDetail(null)} aria-label="Cerrar solicitud" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">×</button></div><dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2"><div><dt className="font-semibold text-gray-500">Categoría</dt><dd className="mt-1 text-gray-900">{detail.category || 'Sin categoría'}</dd></div><div><dt className="font-semibold text-gray-500">Estado</dt><dd className="mt-1 text-gray-900">{labelFor(detail.status)}</dd></div><div><dt className="font-semibold text-gray-500">Responsable</dt><dd className="mt-1 text-gray-900">{detail.ownerName || 'Sin nombre'}</dd></div><div><dt className="font-semibold text-gray-500">Contacto</dt><dd className="mt-1 text-gray-900">{detail.ownerEmail || detail.ownerPhone || 'Sin contacto'}</dd></div><div><dt className="font-semibold text-gray-500">Recibida</dt><dd className="mt-1 text-gray-900">{dateLabel(detail.createdAt)}</dd></div><div><dt className="font-semibold text-gray-500">Business</dt><dd className="mt-1 text-gray-900">{detail.businessId ? 'Solicitud aprobada con negocio vinculado' : 'Sin negocio vinculado'}</dd></div>{detail.description ? <div className="sm:col-span-2"><dt className="font-semibold text-gray-500">Información original</dt><dd className="mt-1 whitespace-pre-wrap text-gray-900">{detail.description}</dd></div> : null}{detail.informationRequest?.message ? <div className="sm:col-span-2"><dt className="font-semibold text-gray-500">Información solicitada</dt><dd className="mt-1 whitespace-pre-wrap text-gray-900">{detail.informationRequest.message}</dd></div> : null}{detail.rejectionReason ? <div className="sm:col-span-2"><dt className="font-semibold text-gray-500">Motivo de rechazo</dt><dd className="mt-1 whitespace-pre-wrap text-gray-900">{detail.rejectionReason}</dd></div> : null}{detail.duplicateSignal ? <div className="sm:col-span-2"><dt className="font-semibold text-amber-700">Posible duplicado</dt><dd className="mt-1 text-gray-900">{detail.duplicateSignal}</dd></div> : null}</dl><details className="mt-5 text-xs text-gray-500"><summary className="cursor-pointer font-semibold">Ver datos técnicos</summary><p className="mt-2">Application: {detail.id}{detail.businessId ? ` · Business: ${detail.businessId}` : ''}</p></details></div></div> : null}
    {requestTarget ? <div role="dialog" aria-modal="true" aria-labelledby="information-request-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"><div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"><h2 id="information-request-title" className="text-lg font-bold text-gray-900">Pedir información</h2><p className="mt-1 text-sm text-gray-600">Indica qué información necesita el solicitante para {requestTarget.name}.</p><label htmlFor="information-message" className="mt-4 block text-sm font-semibold text-gray-800">¿Qué información necesitas del solicitante?</label><textarea id="information-message" value={requestMessage} onChange={event => setRequestMessage(event.target.value)} maxLength={1000} rows={5} placeholder="Confirma la dirección del negocio y un número de teléfono de contacto." className="mt-2 w-full rounded-xl border border-gray-300 px-3 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" />{requestError ? <p role="alert" className="mt-2 text-sm font-medium text-red-700">{requestError}</p> : null}<div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" disabled={busy === requestTarget.id} onClick={() => setRequestTarget(null)} className="rounded-xl border px-4 py-2.5 text-sm font-semibold">Cancelar</button><button type="button" disabled={busy === requestTarget.id} onClick={() => void sendInformationRequest(requestTarget, 'request')} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy === requestTarget.id ? 'Enviando…' : 'Enviar solicitud'}</button></div></div></div> : null}
    {result ? <div role="dialog" aria-modal="true" aria-labelledby="information-result-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"><div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"><h2 id="information-result-title" className="text-lg font-bold text-gray-900">Información solicitada</h2><p className="mt-2 text-sm text-gray-700">Estado: <strong>Necesita información</strong></p><blockquote className="mt-3 border-l-4 border-blue-400 pl-3 text-sm italic text-gray-800">“{result.message}”</blockquote><p className={`mt-3 text-sm font-medium ${result.delivery.status === 'sent' ? 'text-emerald-700' : 'text-amber-800'}`}>{result.delivery.status === 'sent' ? 'Correo enviado' : result.delivery.status === 'skipped' ? 'No hay correo disponible' : 'No se pudo enviar el correo'}</p><div className="mt-5 flex flex-wrap justify-end gap-2">{result.whatsapp ? <a href={result.whatsapp} target="_blank" rel="noreferrer" className="rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-emerald-800">Abrir WhatsApp</a> : null}<button type="button" onClick={() => setResult(null)} className="rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white">Cerrar</button></div></div></div> : null}
  </div>;
}
