'use client';

import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { approveApplicationV2 } from '../../../app/actions/adminBusinessActions';
import { auth } from '../../../firebaseConfig';

export type AdminApplicationRecord = { id: string; name: string; category: string | null; status: string; schemaVersion: number; createdAt: string | null };
type Filter = 'new' | 'needs_info' | 'approved' | 'rejected' | 'all';
const PENDING_FILTERS: Array<[Filter, string]> = [['new', 'Nuevas'], ['needs_info', 'Necesita información']];
const HISTORY_FILTERS: Array<[Filter, string]> = [['approved', 'Aprobadas'], ['rejected', 'Rechazadas'], ['all', 'Todas']];
const isNew = (status: string) => ['submitted', 'pending', 'solicitud'].includes(status);
const labelFor = (status: string) => isNew(status) ? 'Nueva' : status === 'needs_info' ? 'Necesita información' : status === 'approved' ? 'Aprobada' : 'Rechazada';

export default function AdminApplicationsOperations({ applications }: { applications: AdminApplicationRecord[] }) {
  const requested = useSearchParams()?.get('status') || null;
  const [filter, setFilter] = useState<Filter>(['new', 'needs_info', 'approved', 'rejected', 'all'].includes(requested || '') ? requested as Filter : 'new');
  const [items, setItems] = useState(applications);
  const [busy, setBusy] = useState<string | null>(null);
  const counts = useMemo(() => ({
    new: items.filter(item => isNew(item.status)).length,
    needs_info: items.filter(item => item.status === 'needs_info').length,
    approved: items.filter(item => item.status === 'approved').length,
    rejected: items.filter(item => item.status === 'rejected').length,
    all: items.length,
  }), [items]);
  const filtered = useMemo(() => items.filter(item => filter === 'all' || (filter === 'new' ? isNew(item.status) : item.status === filter)), [filter, items]);

  async function update(application: AdminApplicationRecord, action: 'approve' | 'reject' | 'request-info') {
    const user = auth.currentUser;
    if (!user) return alert('La sesión administrativa ya no está disponible.');
    setBusy(application.id);
    try {
      const token = await user.getIdToken();
      if (action === 'approve' && application.schemaVersion === 2) await approveApplicationV2(application.id, token);
      else {
        const response = await fetch('/api/admin/inbox-action', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ itemId: application.id, businessId: application.id, action, type: 'application' }) });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.error || 'No se pudo actualizar la solicitud.');
      }
      const status = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'needs_info';
      setItems(current => current.map(item => item.id === application.id ? { ...item, status } : item));
    } catch (error) { alert(error instanceof Error ? error.message : 'No se pudo actualizar la solicitud.'); }
    finally { setBusy(null); }
  }
  const tabs = (options: Array<[Filter, string]>) => <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar solicitudes">{options.map(([id, label]) => <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={`rounded-xl px-3 py-2 text-sm font-semibold ${filter === id ? 'bg-emerald-600 text-white' : 'border bg-white text-gray-700'}`}>{label} <span aria-hidden="true">{counts[id]}</span></button>)}</div>;

  return <div className="space-y-5">
    <header><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Operación</p><h1 className="mt-1 text-2xl font-bold text-gray-900 sm:text-3xl">Solicitudes</h1><p className="mt-1 text-sm text-gray-600">Decide qué solicitudes iniciales pasan a convertirse en negocio.</p></header>
    <section aria-label="Solicitudes por atender" className="space-y-2"><h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Por atender</h2>{tabs(PENDING_FILTERS)}</section>
    <section aria-label="Historial de solicitudes" className="space-y-2"><h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Historial</h2>{tabs(HISTORY_FILTERS)}</section>
    {filtered.length === 0 ? <p className="rounded-2xl border bg-white p-8 text-center text-gray-500">No hay solicitudes en esta vista.</p> : <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="hidden grid-cols-[minmax(14rem,2fr)_minmax(9rem,1fr)_minmax(9rem,1fr)_auto] gap-4 border-b bg-gray-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500 lg:grid"><span>Solicitud</span><span>Estado</span><span>Fecha</span><span>Acciones</span></div>
      <div className="divide-y divide-gray-200">{filtered.map(application => <article key={application.id} className="p-4 lg:grid lg:grid-cols-[minmax(14rem,2fr)_minmax(9rem,1fr)_minmax(9rem,1fr)_auto] lg:items-center lg:gap-4"><div><h2 className="font-semibold text-gray-900">{application.name}</h2><p className="mt-1 text-xs text-gray-500 lg:hidden">{application.category || 'Sin categoría'} · {application.createdAt ? new Date(application.createdAt).toLocaleDateString('es-MX') : 'Sin fecha'}</p></div><div className="mt-3 lg:mt-0"><span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">{labelFor(application.status)}</span></div><p className="mt-3 text-sm text-gray-600 lg:mt-0">{application.createdAt ? new Date(application.createdAt).toLocaleDateString('es-MX') : '—'}</p><div className="mt-4 flex flex-wrap gap-2 lg:mt-0">{isNew(application.status) ? <><button disabled={busy === application.id} onClick={() => void update(application, 'approve')} className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Aprobar solicitud</button><button disabled={busy === application.id} onClick={() => void update(application, 'request-info')} className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800 disabled:opacity-50">Pedir información</button><button disabled={busy === application.id} onClick={() => void update(application, 'reject')} className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50">Rechazar</button></> : null}</div></article>)}</div>
    </div>}
  </div>;
}
