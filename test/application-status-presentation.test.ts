import { describe, expect, it } from 'vitest';
import { presentApplicationStatus } from '../lib/applicationStatusPresentation';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('presentApplicationStatus', () => {
  it('distinguishes an approved V2 draft from a published business', () => {
    expect(presentApplicationStatus({ type: 'business', businessStatus: 'draft', applicationStatus: 'approved' })).toMatchObject({
      label: 'Aprobada para completar ficha',
      nextStep: 'Completar mi ficha',
    });
    expect(presentApplicationStatus({ type: 'business', businessStatus: 'published', applicationStatus: 'approved' })).toMatchObject({
      label: 'Publicado',
    });
  });

  it('shows actual information requests and terminal states', () => {
    expect(presentApplicationStatus({
      type: 'business',
      businessStatus: 'draft',
      applicationStatus: 'needs_info',
      informationRequest: { status: 'pending', message: 'Agrega la colonia.' },
    })).toMatchObject({ label: 'Falta información', description: 'Agrega la colonia.' });
    expect(presentApplicationStatus({ type: 'application', status: 'rejected' })).toMatchObject({
      label: 'Solicitud rechazada',
      terminal: true,
    });
  });

  it('distinguishes a ready draft from a business already in review', () => {
    expect(presentApplicationStatus({ type: 'business', businessStatus: 'draft', applicationStatus: 'ready_for_review' })).toMatchObject({
      label: 'Lista para revisión',
      description: expect.stringContaining('aún no se ha enviado a revisión'),
      nextStep: 'Enviar ficha a revisión',
    });
    expect(presentApplicationStatus({ type: 'business', businessStatus: 'in_review', applicationStatus: 'ready_for_review' })).toMatchObject({
      label: 'En revisión',
    });
  });

  it('requires sign-in before asking for or routing by email', () => {
    const page = readFileSync(resolve(process.cwd(), 'app/mis-solicitudes/page.tsx'), 'utf8');
    expect(page).toContain('authPersistenceReady');
    expect(page).toContain('onAuthStateChanged');
    expect(page).toContain('El folio confirma que recibimos tu solicitud; no permite consultar su estado.');
    expect(page).not.toContain('type="email"');
  });

  it('returns status details only after the authenticated owner query', () => {
    const route = readFileSync(resolve(process.cwd(), 'app/api/solicitud/[email]/route.ts'), 'utf8');
    expect(route).toContain("where('ownerId', '==', decoded.uid)");
    expect(route).toContain('businessStatus: data.businessStatus');
    expect(route).toContain('applicationStatus: data.applicationStatus');
    expect(route).toContain('informationRequest');
  });
});
