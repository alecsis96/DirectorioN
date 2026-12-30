import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  signInWithGoogle: vi.fn(), onAuthStateChanged: vi.fn(() => () => {}), submitLegacy: vi.fn(), createBusiness: vi.fn(),
}));

vi.mock('../firebaseConfig', () => ({
  auth: { currentUser: null, onAuthStateChanged: mocks.onAuthStateChanged }, db: {}, signInWithGoogle: mocks.signInWithGoogle,
}));
vi.mock('../app/actions/businesses', () => ({ submitNewBusiness: mocks.submitLegacy }));
vi.mock('../app/actions/businessActions', () => ({ createBusinessImmediately: mocks.createBusiness }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => ({ get: () => null }) }));

import BusinessWizard from '../components/BusinessWizard';

const input = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;

async function fillIdentityAndBusiness(user: ReturnType<typeof userEvent.setup>) {
  const additional = screen.queryByText('Añadir tus datos (opcional)');
  if (additional) await user.click(additional);
  await user.type(input('ownerName'), 'Oscar González');
  await user.type(input('ownerEmail'), 'oscar@example.com');
  await user.type(input('ownerPhone'), '9611234567');
  await user.type(input('businessName'), 'Pollería Magón');
}

async function chooseCategory(user: ReturnType<typeof userEvent.setup>, type = 'polleria_rosticeria') {
  await user.selectOptions(screen.getByLabelText('¿Qué ofrece tu negocio?'), type);
}

async function openContact(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByText('Añadir contacto público (opcional)'));
}

function submittedPayload() {
  const [, request] = vi.mocked(fetch).mock.calls[0];
  return JSON.parse(String(request?.body));
}

describe('0.2R.5A simplified public business wizard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, received: true, folio: 'YJG-2026-TEST2345' }), {
      status: 200, headers: { 'content-type': 'application/json' },
    })));
  });

  it('keeps the personal phone private by default', async () => {
    const user = userEvent.setup(); render(<BusinessWizard publicApplicationV2Enabled />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Registra tu negocio gratis' })).toBeInTheDocument();
    await user.click(screen.getByText('Añadir tus datos (opcional)'));
    await user.type(input('ownerPhone'), '9611234567');
    await openContact(user);
    expect(screen.getByRole('checkbox', { name: 'Usar este número como teléfono público del negocio' })).not.toBeChecked();
    expect(screen.getByLabelText('Teléfono público (opcional)')).toHaveValue('');
    expect(screen.queryByRole('checkbox', { name: /también como WhatsApp/ })).not.toBeInTheDocument();
  });

  it('allows a different business contact with a separate WhatsApp choice', async () => {
    const user = userEvent.setup(); render(<BusinessWizard publicApplicationV2Enabled />);
    await screen.findByRole('heading', { name: 'Registra tu negocio gratis' });
    await openContact(user);
    await user.type(screen.getByLabelText('Teléfono público (opcional)'), '9197654321');
    expect(screen.getByLabelText('Teléfono público (opcional)')).toHaveValue('9197654321');
    expect(screen.getByRole('checkbox', { name: /también como WhatsApp/ })).not.toBeChecked();
  });

  it('shares the personal number and enables WhatsApp only after explicit selection', async () => {
    const user = userEvent.setup(); render(<BusinessWizard publicApplicationV2Enabled />);
    await fillIdentityAndBusiness(user); await chooseCategory(user);
    await openContact(user);
    await user.click(screen.getByRole('checkbox', { name: 'Usar este número como teléfono público del negocio' }));
    await user.click(screen.getByRole('checkbox', { name: /también como WhatsApp/ }));
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByTestId('application-summary')).toHaveTextContent('WhatsApp: 9611234567');
  });

  it('requires one category selection before advancing', async () => {
    const user = userEvent.setup(); render(<BusinessWizard publicApplicationV2Enabled />);
    await fillIdentityAndBusiness(user); await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByText('Selecciona un tipo de negocio', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Revisar información' })).not.toBeInTheDocument();
  });

  it('shows the concise owner and business summary on step two', async () => {
    const user = userEvent.setup(); render(<BusinessWizard publicApplicationV2Enabled />);
    await fillIdentityAndBusiness(user); await chooseCategory(user); await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    const summary = await screen.findByTestId('application-summary');
    expect(summary).toHaveTextContent('Oscar González'); expect(summary).toHaveTextContent('oscar@example.com');
    expect(summary).toHaveTextContent('Pollería Magón'); expect(summary).toHaveTextContent('Comida y Bebida · Pollería / Rosticería');
    expect(summary).toHaveTextContent('Teléfono público: No indicado'); expect(screen.getByRole('button', { name: 'Volver' })).toBeEnabled();
    expect(screen.queryByText('¿Qué sigue?')).not.toBeInTheDocument();
  });

  it('keeps the Public Application v2 payload and creates no Firebase user', async () => {
    const user = userEvent.setup(); render(<BusinessWizard publicApplicationV2Enabled />);
    await fillIdentityAndBusiness(user); await chooseCategory(user); await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await user.click(screen.getByRole('button', { name: 'Enviar solicitud' })); await screen.findByTestId('public-application-confirmation');
    expect(submittedPayload()).toEqual({
      ownerName: 'Oscar González', ownerEmail: 'oscar@example.com', ownerPhone: '9611234567',
      business: { businessName: 'Pollería Magón', category: 'Pollería / Rosticería', categoryId: 'polleria_rosticeria', categoryGroupId: 'food' },
      contactWebsite: '',
    });
    expect(mocks.onAuthStateChanged).not.toHaveBeenCalled(); expect(mocks.signInWithGoogle).not.toHaveBeenCalled(); expect(mocks.createBusiness).not.toHaveBeenCalled();
  });

  it('submits without a telephone', async () => {
    const user = userEvent.setup(); render(<BusinessWizard publicApplicationV2Enabled />);
    await user.type(input('ownerEmail'), 'oscar@example.com');
    await user.type(input('businessName'), 'Pollería Magón');
    await chooseCategory(user);
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await user.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    await screen.findByTestId('public-application-confirmation');
    expect(submittedPayload()).not.toHaveProperty('ownerName');
    expect(submittedPayload()).not.toHaveProperty('ownerPhone');
    expect(submittedPayload().business).not.toHaveProperty('phone');
  });

  it('sends opt-in WhatsApp updates to a separate private number', async () => {
    const user = userEvent.setup(); render(<BusinessWizard publicApplicationV2Enabled />);
    await fillIdentityAndBusiness(user); await chooseCategory(user);
    const checkbox = screen.getByRole('checkbox', { name: /recibir avisos de esta solicitud por WhatsApp/i });
    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);
    const phone = screen.getByLabelText('Número para avisos por WhatsApp');
    await user.type(phone, '9195550100');
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    const summary = await screen.findByTestId('application-summary');
    expect(summary).toHaveTextContent('Avisos por WhatsApp (privado): 9195550100');
    expect(summary).toHaveTextContent('Teléfono público: No indicado');
    await user.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    await screen.findByTestId('public-application-confirmation');
    expect(submittedPayload()).toHaveProperty('whatsappUpdatePhone', '9195550100');
    expect(submittedPayload().business).not.toHaveProperty('whatsapp');
  });

  it('keeps submission blocked when Turnstile enforce has no token', async () => {
    const user = userEvent.setup(); render(<BusinessWizard publicApplicationV2Enabled turnstileMode="enforce" turnstileSiteKey="" />);
    await fillIdentityAndBusiness(user); await chooseCategory(user); await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByText(/verificación de seguridad no está disponible/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar solicitud' })).toBeDisabled(); expect(fetch).not.toHaveBeenCalled();
  });

  it('preserves the legacy Google-gated path when Public Application v2 is off', async () => {
    const user = userEvent.setup(); render(<BusinessWizard />); await screen.findByRole('heading', { name: 'Registra tu negocio' });
    await fillIdentityAndBusiness(user); await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(mocks.signInWithGoogle).toHaveBeenCalledOnce()); expect(fetch).not.toHaveBeenCalled();
  });
});
