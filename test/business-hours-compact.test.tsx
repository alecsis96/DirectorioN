import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import BusinessHours from '../components/BusinessHours';

vi.mock('../lib/yajalonTime', () => ({
  getYajalonNow: () => new Date(2026, 11, 28, 10),
}));

it("shows today's hours with the rest of the week collapsed", () => {
  render(<BusinessHours compact hours="Lun-Vie 09:00-17:00; Sáb 09:00-13:00" />);
  expect(screen.getByText('Hoy:').parentElement).toHaveTextContent('09:00–17:00');
  const summary = screen.getByText('Ver semana').closest('summary')!;
  expect(summary.closest('details')).not.toHaveAttribute('open');
  fireEvent.click(summary);
  expect(summary.closest('details')).toHaveAttribute('open');
  expect(screen.getByText('Sábado').nextElementSibling).toHaveTextContent('09:00–13:00');
});

it('does not show a weekly control when hours are unavailable', () => {
  render(<BusinessHours compact />);
  expect(screen.getByText('Horario sin publicar')).toBeInTheDocument();
  expect(screen.queryByText('Ver semana')).not.toBeInTheDocument();
});

