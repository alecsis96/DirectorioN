import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { getAdminBusinessOrigin } from '../lib/adminBusinessOrigin';
import AdminBusinessesOperations, { type AdminBusinessRecord } from '../components/admin/businesses/AdminBusinessesOperations';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('status=draft') }));
vi.mock('../firebaseConfig', () => ({ auth: {} }));

const draft: AdminBusinessRecord = {
  id: 'draft-1', name: 'Negocio de prueba', category: 'Restaurante', contact: '919 674 0344',
  commercialPhone: '919 674 0344', location: 'Avenida Central, Yajalón', businessStatus: 'draft',
  isActive: true, adminStatus: 'active', submittedAt: null, hasOwner: false,
};

it('shows contact and prepares a permission request for an unclaimed draft', () => {
  render(<AdminBusinessesOperations businesses={[draft]} />);
  expect(screen.getByText('919 674 0344')).toBeInTheDocument();
  expect(screen.getByText('Avenida Central, Yajalón')).toBeInTheDocument();
  const whatsapp = screen.getByRole('link', { name: 'Intentar WhatsApp' });
  const url = new URL(whatsapp.getAttribute('href')!);
  expect(url.pathname).toBe('/529196740344');
  expect(url.searchParams.get('text')).toMatch(/autorización.*gratis/);
  expect(screen.getByRole('link', { name: 'Llamar' })).toHaveAttribute('href', 'tel:+529196740344');
  expect(screen.queryByRole('button', { name: 'Recordar' })).not.toBeInTheDocument();
});

it('prefers the explicitly listed WhatsApp number over a landline', () => {
  render(<AdminBusinessesOperations businesses={[{ ...draft, commercialWhatsapp: '919 111 2222' }]} />);
  expect(screen.getByRole('link', { name: 'Pedir autorización por WhatsApp' })).toHaveAttribute('href', expect.stringContaining('wa.me/529191112222'));
});

it('does not offer outreach to an unclaimed draft with no commercial number', () => {
  render(<AdminBusinessesOperations businesses={[{ ...draft, contact: null, commercialPhone: null }]} />);
  expect(screen.getByText('Por confirmar')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /whatsapp/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Llamar' })).not.toBeInTheDocument();
});

it('keeps the separate owner reminder for claimed drafts', () => {
  render(<AdminBusinessesOperations businesses={[{ ...draft, hasOwner: true, responsiblePhone: '919 111 2222' }]} />);
  expect(screen.getByRole('button', { name: 'Recordar' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Abrir WhatsApp' })).toBeInTheDocument();
});

it('filters imported drafts separately from applications and labels the Maps selection', () => {
  render(<AdminBusinessesOperations businesses={[
    { ...draft, id: 'maps', name: 'Ficha importada', origin: 'imported', fromMapsSearch: true },
    { ...draft, id: 'applied', name: 'Ficha solicitada', origin: 'application' },
    { ...draft, id: 'legacy', name: 'Ficha anterior' },
  ]} />);
  expect(screen.getByText('Importados · Selección de Maps')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Origen'), { target: { value: 'imported' } });
  expect(screen.getByText('Ficha importada')).toBeInTheDocument();
  expect(screen.queryByText('Ficha solicitada')).not.toBeInTheDocument();
  expect(screen.queryByText('Ficha anterior')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Origen'), { target: { value: 'application' } });
  expect(screen.getByText('Ficha solicitada')).toBeInTheDocument();
  expect(screen.queryByText('Ficha importada')).not.toBeInTheDocument();
});

it('classifies provenance from the saved record and leaves unidentified records separate', () => {
  expect(getAdminBusinessOrigin({ createdVia: 'source_review' })).toBe('imported');
  expect(getAdminBusinessOrigin({ importSource: { denueId: '123' } })).toBe('imported');
  expect(getAdminBusinessOrigin({ createdVia: 'admin_assisted' })).toBe('assisted');
  expect(getAdminBusinessOrigin({ sourceApplicationId: 'application-1' })).toBe('application');
  expect(getAdminBusinessOrigin({ sourceApplicationId: ' ' })).toBe('unknown');
});
