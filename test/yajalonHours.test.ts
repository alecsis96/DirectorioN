import { describe, expect, it } from 'vitest';
import { getBusinessStatusForSchedule } from '../components/BusinessHours';
import { resolveCardStatusChip } from '../components/businessCardContent';
import { getYajalonNow } from '../lib/yajalonTime';

describe('business hours use Yajalón wall clock', () => {
  it('converts a UTC instant to the correct Mexico City weekday and hour', () => {
    const now = getYajalonNow(new Date('2026-12-12T04:00:00.000Z'));
    expect(now.getDay()).toBe(5);
    expect(now.getHours()).toBe(22);
  });

  it('recognizes structured hours and omits unknown or malformed status', () => {
    const open = getBusinessStatusForSchedule(undefined, { lunes: { abierto: true, desde: '08:00', hasta: '18:00' } }, new Date(2026, 0, 5, 9, 0));
    expect(open.isOpen).toBe(true);
    expect(open.closesAt).toBe('18:00');
    expect(resolveCardStatusChip({ id: 'x', name: 'x', category: 'Otro', colonia: '', isOpen: 'si', address: '', hours: 'sin horario legible' })).toBeNull();
    expect(resolveCardStatusChip({ id: 'y', name: 'y', category: 'Otro', colonia: '', isOpen: 'si', address: '' })).toBeNull();
  });

  it('does not trust a legacy open flag when structured hours are empty', () => {
    expect(resolveCardStatusChip({
      id: 'legacy-open-without-hours',
      name: 'Negocio de prueba',
      category: 'Comida',
      colonia: '',
      isOpen: 'si',
      address: '',
      horarios: {},
    })).toBeNull();
  });

  it('shows open when the current Yajalón weekday schedule is valid', () => {
    const now = getYajalonNow();
    const day = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][now.getDay()];
    expect(resolveCardStatusChip({
      id: 'scheduled-open',
      name: 'Negocio de prueba',
      category: 'Comida',
      colonia: '',
      address: '',
      horarios: { [day]: { abierto: true, desde: '00:00', hasta: '23:59' } },
    })).toEqual({ tone: 'open', label: 'Abierto' });
  });
});
