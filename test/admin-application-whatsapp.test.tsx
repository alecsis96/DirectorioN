import React from 'react';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import AdminApplicationsOperations, { type AdminApplicationRecord } from '../components/admin/applications/AdminApplicationsOperations';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('status=approved') }));
vi.mock('../firebaseConfig', () => ({ auth: {} }));
vi.mock('../app/actions/adminBusinessActions', () => ({ approveApplicationV2: vi.fn() }));

const application: AdminApplicationRecord = {
  id: 'app-1', name: 'Negocio de prueba', category: 'Restaurante',
  status: 'approved', schemaVersion: 2, createdAt: null, businessId: 'business-1',
  ownerPhone: '9195550199',
};

it('opens an editable approval notice for the private opt-in number only', () => {
  render(<AdminApplicationsOperations applications={[
    { ...application, whatsappUpdatePhone: '9195550100', invitationDelivered: true },
    { ...application, id: 'app-2', name: 'Negocio sin autorización' },
  ]} />);
  const link = screen.getByRole('link', { name: 'Avisar por WhatsApp' });
  const url = new URL(link.getAttribute('href')!);
  expect(url.pathname).toBe('/529195550100');
  expect(url.searchParams.get('text')).toContain('Te enviamos un enlace a tu correo');
  expect(url.searchParams.get('text')).not.toContain('http');
});

it('avoids saying the invitation was sent when delivery is unconfirmed', () => {
  render(<AdminApplicationsOperations applications={[{ ...application, whatsappUpdatePhone: '9195550100' }]} />);
  const link = screen.getByRole('link', { name: 'Avisar por WhatsApp' });
  expect(new URL(link.getAttribute('href')!).searchParams.get('text')).toContain('Si todavía no recibiste');
});
