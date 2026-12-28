import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BusinessModalWrapper from '../components/BusinessModalWrapper';
import FavoritosClient from '../components/FavoritosClient';
import { useSearchSuggestions } from '../hooks/useSearchSuggestions';

const navigation = vi.hoisted(() => ({ push: vi.fn(), search: new URLSearchParams() }));
vi.mock('next/navigation', () => ({
  useRouter: () => navigation,
  useSearchParams: () => navigation.search,
}));
vi.mock('../context/FavoritesContext', () => {
  const favorites = ['coffee', 'hidden'];
  return { useFavorites: () => ({ favorites }) };
});
vi.mock('../components/BusinessCard', () => ({
  default: ({ business, onViewDetails }: {
    business: { name: string };
    onViewDetails: (business: { name: string }) => void;
  }) => <button onClick={() => onViewDetails(business)}>{business.name}</button>,
}));
vi.mock('../components/BusinessDetailView', () => ({
  default: ({ business }: { business: { name: string } }) => <h2>{business.name}</h2>,
}));
vi.mock('../lib/telemetry', () => ({ trackBusinessInteraction: vi.fn() }));

const preview = { id: 'coffee', name: 'Vista previa', description: 'Resumen' };
const coffee = { id: 'coffee', name: 'Café del centro', category: 'Cafetería' };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  navigation.search.delete('negocio');
});

describe('public business consumers', () => {
  it('loads modal details from the server even when a preview contains a description', async () => {
    const fetch = vi.fn(async () => Response.json({ businesses: [coffee] }));
    vi.stubGlobal('fetch', fetch);
    render(<BusinessModalWrapper businessPreview={preview} onClose={vi.fn()} />);
    expect(await screen.findByRole('heading', { name: coffee.name })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/businesses/public?id=coffee', expect.any(Object));
  });

  it('loads favorites in a batch, skips hidden records and reuses the public result for the modal', async () => {
    const fetch = vi.fn(async () => Response.json({ businesses: [coffee] }));
    vi.stubGlobal('fetch', fetch);
    const { rerender } = render(<FavoritosClient />);
    expect(await screen.findByText(coffee.name)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: coffee.name }));
    expect(navigation.push).toHaveBeenCalledWith('/favoritos?negocio=coffee', { scroll: false });
    navigation.search.set('negocio', 'coffee');
    rerender(<FavoritosClient />);
    expect(await screen.findByRole('heading', { name: coffee.name })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/api/businesses/public?id=coffee&id=hidden', expect.any(Object));
  });

  it('loads business suggestions with only the public lookup', async () => {
    const fetch = vi.fn(async () => Response.json({ suggestions: [coffee] }));
    vi.stubGlobal('fetch', fetch);
    const categories = ['Cafetería'];
    const { result } = renderHook(() => useSearchSuggestions('caf', categories));
    await waitFor(() => expect(result.current.suggestions).toContainEqual({ ...coffee, type: 'business' }));
    expect(fetch).toHaveBeenCalledWith('/api/businesses/public?q=caf', expect.any(Object));
  });
});
