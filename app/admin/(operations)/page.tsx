import Link from 'next/link';
import { requireAdminPage } from '@/lib/server/adminPageAuthorization';
import { getAdminOperationsSummary } from '@/lib/server/adminOperationsSummary';

export const metadata = { title: 'Panel de administración' };

export default async function AdminPanelPage() {
  await requireAdminPage('/admin');
  const summary = await getAdminOperationsSummary();
  const metrics = [
    ['Solicitudes nuevas', summary.newApplications, '/admin/solicitudes?status=new'],
    ['Necesitan información', summary.needsInfoApplications, '/admin/solicitudes?status=needs_info'],
    ['Negocios en revisión', summary.businessesInReview, '/admin/businesses?status=in_review'],
    ['Negocios publicados', summary.publishedBusinesses, '/admin/businesses?status=published'],
    ['Negocios pausados', summary.pausedBusinesses, '/admin/businesses?status=paused'],
    ['Borradores', summary.draftBusinesses, '/admin/businesses?status=draft'],
  ] as const;
  const attention = [
    ['solicitud nueva', summary.newApplications, '/admin/solicitudes?status=new', 'Revisar'],
    ['negocio en revisión', summary.businessesInReview, '/admin/businesses?status=in_review', 'Revisar'],
    ['solicitud que necesita información', summary.needsInfoApplications, '/admin/solicitudes?status=needs_info', 'Ver'],
  ] as const;

  return <div className="space-y-7">
    <header><p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Administración</p><h1 className="mt-1 text-2xl font-bold text-gray-900 sm:text-3xl">Panel</h1><p className="mt-1 text-sm text-gray-600">Lo que necesita atención y el estado actual de la operación.</p></header>
    <section aria-label="Resumen de operación" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {metrics.map(([label, value, href]) => <Link key={label} href={href} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-emerald-300 hover:shadow">
        <p className="text-sm font-medium text-gray-600">{label}</p><p className="mt-2 text-3xl font-bold text-gray-900">{value}</p>
      </Link>)}
    </section>
    <section aria-labelledby="attention-title" className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><div><h2 id="attention-title" className="text-lg font-bold text-gray-900">Necesita tu atención</h2><p className="mt-1 text-sm text-gray-600">Accesos directos a las tareas que requieren una decisión.</p></div><Link href="/admin/observabilidad" className="text-sm font-semibold text-emerald-700 hover:underline">Ver observabilidad</Link></div>
      <div className="mt-4 divide-y divide-amber-200 rounded-xl border border-amber-200 bg-white">
        {attention.map(([label, value, href, action]) => <div key={label} className="flex items-center justify-between gap-3 p-3 sm:px-4"><p className="text-sm text-gray-800"><span className="font-bold">{value}</span> {label}{value === 1 ? '' : 's'}</p><Link href={href} className="rounded-lg border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">{action}</Link></div>)}
      </div>
    </section>
  </div>;
}
