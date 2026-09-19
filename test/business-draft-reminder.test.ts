import { describe, expect, it, vi } from 'vitest';
import { remindBusinessDraft } from '../lib/server/businessDraftReminder';

type Stored = { data: Record<string, any> };
function memoryDb(initial: Record<string, Record<string, any>>) {
  const records = new Map<string, Stored>(Object.entries(initial).map(([path, data]) => [path, { data: structuredClone(data) }]));
  const reference = (path: string) => ({ path, get: async () => { const record = records.get(path); return { exists: Boolean(record), data: () => record?.data }; }, set: async (data: Record<string, any>, options?: { merge?: boolean }) => { const current = records.get(path)?.data || {}; records.set(path, { data: options?.merge ? { ...current, ...data } : data }); } });
  const db: any = { collection: (name: string) => ({ doc: (id: string) => reference(`${name}/${id}`) }), doc: (path: string) => reference(path), runTransaction: async (work: (transaction: any) => Promise<any>) => work({ get: (ref: any) => ref.get(), create: (ref: any, data: Record<string, any>) => { if (records.has(ref.path)) throw new Error('ALREADY_EXISTS'); return ref.set(data); } }) };
  return { db, records };
}
const ownerAuth = { getUser: vi.fn(async () => ({ email: 'owner@example.test' })) };

describe('business draft reminders', () => {
  it('reminds an owned draft without changing its status or application state', async () => {
    const sendEmail = vi.fn(async () => ({ sent: true }));
    const business = { name: 'Kurkuma', ownerId: 'owner-1', businessStatus: 'draft', applicationStatus: 'approved', reviewSubmissionVersion: 3 };
    const { db, records } = memoryDb({ 'businesses/b1': business });
    const result = await remindBusinessDraft({ db, auth: ownerAuth as any, businessId: 'b1', requestedBy: 'admin', idempotencyKey: 'draft-reminder-1', sendEmail: sendEmail as any });
    expect(result).toMatchObject({ kind: 'draft', delivery: { status: 'sent' } });
    expect(records.get('businesses/b1')?.data).toEqual(business);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'owner@example.test', correctionsMessage: undefined }));
  });

  it('reuses pending corrections without changing timestamps or review version', async () => {
    const sendEmail = vi.fn(async () => ({ sent: true }));
    const requestedAt = new Date('2026-09-10T00:00:00.000Z');
    const business = { name: 'Kurkuma', ownerId: 'owner-1', businessStatus: 'draft', applicationStatus: 'approved', reviewSubmissionVersion: 3, reviewChangesRequest: { status: 'pending', message: 'Corrige el horario.', requestedAt, reviewVersion: 3 } };
    const { db, records } = memoryDb({ 'businesses/b1': business });
    const result = await remindBusinessDraft({ db, auth: ownerAuth as any, businessId: 'b1', requestedBy: 'admin', idempotencyKey: 'draft-reminder-2', sendEmail: sendEmail as any });
    expect(result.kind).toBe('corrections');
    expect(records.get('businesses/b1')?.data).toEqual(business);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ correctionsMessage: 'Corrige el horario.' }));
  });

  it('skips a missing recipient and keeps the draft unchanged', async () => {
    const sendEmail = vi.fn();
    const business = { name: 'Sin dueño', businessStatus: 'draft', applicationStatus: 'approved' };
    const { db, records } = memoryDb({ 'businesses/b1': business });
    const result = await remindBusinessDraft({ db, auth: { getUser: vi.fn() } as any, businessId: 'b1', requestedBy: 'admin', idempotencyKey: 'draft-reminder-3', sendEmail: sendEmail as any });
    expect(result.delivery).toEqual({ status: 'skipped', skipReason: 'missing_owner_email' });
    expect(records.get('businesses/b1')?.data).toEqual(business);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('keeps a draft unchanged when SMTP fails', async () => {
    const business = { name: 'Kurkuma', ownerId: 'owner-1', businessStatus: 'draft', applicationStatus: 'approved' };
    const { db, records } = memoryDb({ 'businesses/b1': business });
    const result = await remindBusinessDraft({ db, auth: ownerAuth as any, businessId: 'b1', requestedBy: 'admin', idempotencyKey: 'draft-reminder-4', sendEmail: vi.fn(async () => ({ sent: false, failureReason: 'smtp_auth_failed' })) as any });
    expect(result.delivery.status).toBe('failed');
    expect(records.get('businesses/b1')?.data).toEqual(business);
  });
});