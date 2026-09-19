import fs from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('../firebaseConfig', () => ({ auth: { currentUser: { getIdToken: vi.fn().mockResolvedValue('admin-token') } } }));
vi.mock('../app/actions/adminBusinessActions', () => ({ approveApplicationV2: vi.fn() }));

import AdminApplicationsOperations from '../components/admin/applications/AdminApplicationsOperations';
import AdminBusinessesOperations, { type AdminBusinessRecord } from '../components/admin/businesses/AdminBusinessesOperations';

const businesses: AdminBusinessRecord[] = [
  { id: 'review', name: 'Por revisar', category: 'Comida', businessStatus: 'in_review', isActive: false, adminStatus: 'active', submittedAt: '2026-09-09T10:00:00.000Z' },
  { id: 'published', name: 'Ya publicado', category: 'Servicios', businessStatus: 'published', isActive: true, adminStatus: 'active', submittedAt: null },
  { id: 'draft', name: 'En borrador', category: null, businessStatus: 'draft', isActive: true, adminStatus: 'active', submittedAt: null },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('R5E-A admin operational boundaries', () => {
  it('shows a new application only in Solicitudes', () => {
    render(<AdminApplicationsOperations applications={[{ id: 'a1', name: 'Solicitud nueva', category: null, status: 'submitted', schemaVersion: 2, createdAt: null }]} />);
    expect(screen.getByText('Solicitud nueva')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Aprobar solicitud' })).toBeTruthy();
  });

  it('shows request counters and separates attention from history', () => {
    render(<AdminApplicationsOperations applications={[
      { id: 'new', name: 'Nueva', category: null, status: 'submitted', schemaVersion: 2, createdAt: null },
      { id: 'info', name: 'Datos', category: null, status: 'needs_info', schemaVersion: 2, createdAt: null },
      { id: 'approved', name: 'Histórica', category: null, status: 'approved', schemaVersion: 2, createdAt: null },
    ]} />);
    expect(screen.getByRole('region', { name: 'Solicitudes por atender' })).toHaveTextContent('Nuevas 1');
    expect(screen.getByRole('region', { name: 'Historial de solicitudes' })).toHaveTextContent('Aprobadas 1');
  });

  it('shows in_review in Negocios by default', () => {
    render(<AdminBusinessesOperations businesses={businesses} />);
    expect(screen.getByText('Por revisar')).toBeTruthy();
    expect(screen.getAllByText('En revisión')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Activar' })).toBeNull();
    expect(screen.queryByText('Ya publicado')).toBeNull();
  });

  it('shows business counters and supports a compact search', () => {
    render(<AdminBusinessesOperations businesses={businesses} />);
    expect(screen.getByRole('tab', { name: 'En revisión' })).toHaveTextContent('1');
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar negocios' }), { target: { value: 'Por revisar' } });
    expect(screen.getByText('Por revisar')).toBeTruthy();
  });

  it('keeps published and paused mutually exclusive, including legacy active-by-default records', () => {
    const operationalBusinesses = [
      { id: 'active', name: 'Activo', category: null, businessStatus: 'published', isActive: true, adminStatus: null, submittedAt: null },
      { id: 'legacy-active', name: 'Activo histórico', category: null, businessStatus: 'published', adminStatus: null, submittedAt: null } as AdminBusinessRecord,
      { id: 'paused', name: 'Negocio pausado', category: null, businessStatus: 'published', isActive: false, adminStatus: 'paused', submittedAt: null },
    ];
    render(<AdminBusinessesOperations businesses={operationalBusinesses} />);
    expect(screen.getByRole('tab', { name: 'Publicados' })).toHaveTextContent('2');
    expect(screen.getByRole('tab', { name: 'Pausados' })).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('tab', { name: 'Publicados' }));
    expect(screen.getByText('Activo')).toBeTruthy();
    expect(screen.getByText('Activo histórico')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Negocio pausado' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Pausados' }));
    expect(screen.getByRole('heading', { name: 'Negocio pausado' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Todos' }));
    expect(screen.getByText('Activo')).toBeTruthy();
    expect(screen.getByText('Activo histórico')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Negocio pausado' })).toBeTruthy();
  });

  it('does not model in_review as a Solicitudes filter or action', () => {
    render(<AdminApplicationsOperations applications={[]} />);
    expect(screen.queryByRole('tab', { name: 'En revisión' })).toBeNull();
  });

  it('requires an explicit message before a new application can request information', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminApplicationsOperations applications={[{ id: 'application-1', name: 'Solicitud', category: 'Servicios', status: 'submitted', schemaVersion: 2, createdAt: null, ownerName: 'Responsable', ownerEmail: 'responsable@example.test' }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir información' }));
    expect(screen.getByRole('dialog', { name: 'Pedir información' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe qué información necesita');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the request message and gives operational feedback after confirmation', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ informationRequest: { message: 'Confirma la dirección.', requestedAt: '2026-09-17T00:00:00.000Z', version: 1 }, delivery: { status: 'sent' } }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminApplicationsOperations applications={[{ id: 'application-1', name: 'Solicitud', category: 'Servicios', status: 'submitted', schemaVersion: 2, createdAt: null, ownerName: 'Responsable', ownerEmail: 'responsable@example.test', ownerPhone: '9610000000' }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir información' }));
    fireEvent.change(screen.getByLabelText('¿Qué información necesitas del solicitante?'), { target: { value: 'Confirma la dirección.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/application-information-request');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ applicationId: 'application-1', action: 'request', message: 'Confirma la dirección.' });
    expect(screen.getByRole('dialog', { name: 'Información solicitada' })).toHaveTextContent('Correo enviado');
    expect(screen.getByRole('link', { name: 'Abrir WhatsApp' }).getAttribute('href')).toContain('wa.me/529610000000');
  });

  it('keeps approved applications historical and links their associated business', () => {
    render(<AdminApplicationsOperations applications={[{ id: 'application-1', name: 'Aprobada', category: null, status: 'approved', schemaVersion: 2, createdAt: null, businessId: 'business-1' }]} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Aprobadas' }));
    expect(screen.getByRole('link', { name: 'Ver negocio' }).getAttribute('href')).toBe('/admin/businesses?businessId=business-1');
    expect(screen.queryByRole('button', { name: 'Aprobar solicitud' })).toBeNull();
  });

  it('keeps the legacy pending route as an exact redirect', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'app/admin/pending-businesses/page.tsx'), 'utf8');
    expect(source).toContain("redirect('/admin/businesses?status=in_review')");
  });

  it('labels the final review action Publicar and never Aprobar', () => {
    render(<AdminBusinessesOperations businesses={businesses} />);
    expect(screen.getByRole('button', { name: 'Publicar' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Aprobar/ })).toBeNull();
  });

  it('requires a real message and sends request_changes from the corrections dialog', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminBusinessesOperations businesses={businesses} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir correcciones' }));
    expect(screen.getByRole('dialog', { name: 'Pedir correcciones' })).toBeTruthy();
    const message = screen.getByLabelText('¿Qué necesita corregir el propietario?');
    fireEvent.change(message, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar correcciones' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe qué necesita corregir');
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(message, { target: { value: 'Aclara la ubicación del negocio.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar correcciones' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      businessId: 'review', action: 'request_changes', notes: 'Aclara la ubicación del negocio.',
    });
  });

  it('removes Inbox and pending businesses from operational navigation', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'components/admin/shared/AdminSidebar.tsx'), 'utf8');
    expect(source).not.toContain("label: 'Inbox'");
    expect(source).not.toContain("href: '/admin/pending-businesses'");
    expect(source).toContain("label: 'Panel'");
    const legacyNavigation = fs.readFileSync(path.join(process.cwd(), 'components/AdminNavigation.tsx'), 'utf8');
    expect(legacyNavigation).toContain("href: '/admin', label: 'Panel'");
    expect(legacyNavigation).toContain("href: '/admin/solicitudes', label: 'Solicitudes'");
  });

  it('does not render plan filters or controls', () => {
    render(<AdminBusinessesOperations businesses={businesses} />);
    expect(screen.queryByText('Todos los planes')).toBeNull();
    expect(screen.queryByText('Perfil base')).toBeNull();
    expect(screen.queryByText('Premium')).toBeNull();
  });

  it('keeps published businesses administrable', () => {
    render(<AdminBusinessesOperations businesses={businesses} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Publicados' }));
    expect(screen.getByText('Ya publicado')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Administrar' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeTruthy();
  });

  it('keeps review decisions together with a preview of submitted data', () => {
    render(<AdminBusinessesOperations businesses={[{ ...businesses[0], description: 'Descripción', contact: '9610000000', location: 'Centro', hours: 'Lun 9-18' }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Revisar' }));
    expect(screen.getByRole('dialog', { name: 'Por revisar' })).toHaveTextContent('Vista previa · solo administradores');
    expect(screen.getByRole('dialog', { name: 'Por revisar' })).toHaveTextContent('Descripción');
    expect(screen.getAllByRole('button', { name: 'Publicar' }).length).toBeGreaterThan(0);
    const source = fs.readFileSync(path.join(process.cwd(), 'components/admin/businesses/AdminBusinessesOperations.tsx'), 'utf8');
    const adminPage = fs.readFileSync(path.join(process.cwd(), 'app/admin/businesses/page.tsx'), 'utf8');
    const publicPage = fs.readFileSync(path.join(process.cwd(), 'app/negocios/[id]/page.tsx'), 'utf8');
    expect(source).not.toContain('href={`/negocios/${reviewTarget.id}`}');
    expect(adminPage).toContain("requireAdminPage('/admin/businesses')");
    expect(publicPage).toContain('isVisible(data)');
  });

  it('reports correction email status and offers a manual WhatsApp conversation only with a valid phone', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, email: { status: 'sent' } }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminBusinessesOperations businesses={[{ ...businesses[0], contact: '961 000 0000' }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir correcciones' }));
    fireEvent.change(screen.getByLabelText('¿Qué necesita corregir el propietario?'), { target: { value: 'Corrige el horario.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar correcciones' }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Correcciones solicitadas' })).toHaveTextContent('Correo enviado'));
    const whatsapp = screen.getByRole('link', { name: 'Abrir WhatsApp' });
    expect(whatsapp.getAttribute('href')).toContain('https://wa.me/529610000000?text=');
    expect(decodeURIComponent(whatsapp.getAttribute('href') || '')).toContain('Corrige el horario.');
  });

  it('explains a missing owner email while keeping manual WhatsApp available', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, email: { status: 'skipped', skipReason: 'missing_owner_email' } }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminBusinessesOperations businesses={[{ ...businesses[0], contact: '9610000000' }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir correcciones' }));
    fireEvent.change(screen.getByLabelText('¿Qué necesita corregir el propietario?'), { target: { value: 'Corrige el horario.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar correcciones' }));
    await waitFor(() => expect(screen.getByText('No encontramos un correo del propietario para notificarle.')).toBeTruthy());
    expect(screen.getByRole('link', { name: 'Abrir WhatsApp' })).toBeTruthy();
  });

  it('keeps SMTP failures distinct from a missing recipient in the admin copy', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, email: { status: 'failed' } }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminBusinessesOperations businesses={businesses} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir correcciones' }));
    fireEvent.change(screen.getByLabelText('¿Qué necesita corregir el propietario?'), { target: { value: 'Corrige el horario.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar correcciones' }));
    await waitFor(() => expect(screen.getByText('No se pudo enviar el correo.')).toBeTruthy());
  });

  it('keeps drafts visible through their canonical filter', () => {
    render(<AdminBusinessesOperations businesses={businesses} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Borradores' }));
    expect(screen.getByText('En borrador')).toBeTruthy();
    expect(screen.getByText('Sin propietario')).toBeTruthy();
  });

  it('classifies owned drafts and pending corrections with contextual actions', () => {
    render(<AdminBusinessesOperations businesses={[
      { id: 'owned-draft', name: 'Pendiente', category: null, businessStatus: 'draft', isActive: true, adminStatus: 'active', submittedAt: null, hasOwner: true, responsiblePhone: '9610000000' },
      { id: 'changes-draft', name: 'Correcciones', category: null, businessStatus: 'draft', isActive: true, adminStatus: 'active', submittedAt: null, hasOwner: true, responsiblePhone: '9610000000', reviewChangesRequest: { status: 'pending', message: 'Corrige el horario.', requestedAt: '2026-09-17T00:00:00.000Z', reviewVersion: 3 } },
    ]} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Borradores' }));
    expect(screen.getByText('Pendiente de completar')).toBeTruthy();
    expect(screen.getByText('Correcciones pendientes')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Recordar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Recordar correcciones' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Abrir WhatsApp' })).toHaveLength(2);
  });

  it('prepares a draft reminder without claiming WhatsApp was sent', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ kind: 'corrections', delivery: { status: 'skipped', skipReason: 'missing_owner_email' } }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminBusinessesOperations businesses={[{ id: 'draft', name: 'Correcciones', category: null, businessStatus: 'draft', isActive: true, adminStatus: 'active', submittedAt: null, hasOwner: true, responsiblePhone: '9610000000', reviewChangesRequest: { status: 'pending', message: 'Corrige el horario.', requestedAt: null, reviewVersion: 3 } }]} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Borradores' }));
    fireEvent.click(screen.getByRole('button', { name: 'Recordar correcciones' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/business-draft-reminder');
    expect(screen.getByRole('dialog', { name: 'Recordatorio preparado' })).toHaveTextContent('No encontramos correo del propietario.');
    expect(screen.getAllByRole('link', { name: 'Abrir WhatsApp' })[1].getAttribute('href')).toContain('wa.me/529610000000');
    expect(screen.queryByText('WhatsApp enviado')).toBeNull();
  });

  it('retains server-side admin authorization on every entry page', () => {
    for (const file of ['app/admin/(operations)/page.tsx', 'app/admin/(operations)/solicitudes/page.tsx', 'app/admin/businesses/page.tsx', 'app/admin/pending-businesses/page.tsx']) {
      expect(fs.readFileSync(path.join(process.cwd(), file), 'utf8')).toContain('requireAdminPage(');
    }
    const requestRoute = fs.readFileSync(path.join(process.cwd(), 'app/api/admin/application-information-request/route.ts'), 'utf8');
    expect(requestRoute).toContain('assertRevocationCheckedAdminToken');
    expect(requestRoute).toContain("'Cache-Control': 'no-store'");
  });

  it('uses aggregate-only summary reads and replaces the desktop FAB with Alta asistida', () => {
    const summary = fs.readFileSync(path.join(process.cwd(), 'lib/server/adminOperationsSummary.ts'), 'utf8');
    const panel = fs.readFileSync(path.join(process.cwd(), 'app/admin/(operations)/page.tsx'), 'utf8');
    const fab = fs.readFileSync(path.join(process.cwd(), 'components/admin/shared/AdminFab.tsx'), 'utf8');
    expect(summary).toContain('.count().get()');
    expect(summary).toContain("publishedTotal - pausedBusinesses");
    expect(summary).toContain("where('isActive', '==', false)");
    expect(panel).toContain('Necesita tu atención');
    expect(panel).toContain('Negocios pausados');
    expect(panel).toContain('/admin/solicitudes?status=needs_info');
    expect(fab).toContain('+ Alta asistida');
    expect(fab).toContain('lg:hidden');
  });
});
