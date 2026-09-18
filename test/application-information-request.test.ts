import { describe, expect, it, vi } from 'vitest';
import { requestApplicationInformation } from '../lib/server/applicationInformationRequestWorkflow';

type Stored = { data: Record<string, any> };

function memoryDb(initial: Record<string, Record<string, any>>) {
  const records = new Map<string, Stored>(Object.entries(initial).map(([path, data]) => [path, { data: structuredClone(data) }]));
  const reference = (path: string) => ({
    path,
    get: async () => {
      const record = records.get(path);
      return { exists: Boolean(record), data: () => record?.data };
    },
    set: async (data: Record<string, any>, options?: { merge?: boolean }) => {
      const current = records.get(path)?.data || {};
      records.set(path, { data: options?.merge ? { ...current, ...data } : data });
    },
  });
  const db: any = {
    collection: (name: string) => ({ doc: (id: string) => reference(`${name}/${id}`) }),
    runTransaction: async (work: (transaction: any) => Promise<any>) => {
      const transaction = {
        get: (ref: any) => ref.get(),
        update: (ref: any, data: Record<string, any>) => ref.set(data, { merge: true }),
        create: (ref: any, data: Record<string, any>) => {
          if (records.has(ref.path)) throw new Error('ALREADY_EXISTS');
          return ref.set(data);
        },
      };
      return work(transaction);
    },
  };
  return { db, records };
}

describe('application information request workflow', () => {
  const application = {
    status: 'submitted', schemaVersion: 2, ownerEmail: 'applicant@example.test', ownerName: 'Ana',
    business: { businessName: 'Cafetería' }, businessId: null,
  };

  it('requires a real message without changing an application', async () => {
    const { db, records } = memoryDb({ 'applications/application-1': application });
    await expect(requestApplicationInformation({ db, applicationId: 'application-1', action: 'request', message: '   ', requestedBy: 'admin', idempotencyKey: 'request-key-1' })).rejects.toThrow('INFORMATION_MESSAGE_INVALID');
    expect(records.get('applications/application-1')?.data.status).toBe('submitted');
  });

  it('moves only the application to needs_info, persists its message, and emails its applicant', async () => {
    const sendEmail = vi.fn().mockResolvedValue({ sent: true });
    const { db, records } = memoryDb({ 'applications/application-1': application, 'businesses/business-1': { businessStatus: 'draft' } });
    const result = await requestApplicationInformation({ db, applicationId: 'application-1', action: 'request', message: 'Confirma la dirección.', requestedBy: 'admin', idempotencyKey: 'request-key-2', now: new Date('2026-09-17T00:00:00.000Z'), sendEmail });
    expect(result.delivery.status).toBe('sent');
    expect(records.get('applications/application-1')?.data).toMatchObject({ status: 'needs_info', informationRequest: { message: 'Confirma la dirección.', status: 'pending', version: 1 } });
    expect(records.get('businesses/business-1')?.data).toEqual({ businessStatus: 'draft' });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'applicant@example.test', businessName: 'Cafetería', message: 'Confirma la dirección.' }));
  });

  it('does not reverse needs_info if email delivery fails and never uses a business contact', async () => {
    const sendEmail = vi.fn().mockResolvedValue({ sent: false, failureReason: 'smtp_delivery_failed' });
    const { db, records } = memoryDb({ 'applications/application-1': { ...application, ownerEmail: undefined, emailContact: 'commercial@example.test', business: { businessName: 'Cafetería', emailContact: 'commercial@example.test' } } });
    const result = await requestApplicationInformation({ db, applicationId: 'application-1', action: 'request', message: 'Confirma la dirección.', requestedBy: 'admin', idempotencyKey: 'request-key-3', sendEmail });
    expect(result.delivery).toEqual({ status: 'skipped', skipReason: 'missing_application_email' });
    expect(records.get('applications/application-1')?.data.status).toBe('needs_info');
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('does not reverse needs_info when SMTP delivery fails', async () => {
    const sendEmail = vi.fn().mockResolvedValue({ sent: false, failureReason: 'smtp_delivery_failed' });
    const { db, records } = memoryDb({ 'applications/application-1': application });
    const result = await requestApplicationInformation({ db, applicationId: 'application-1', action: 'request', message: 'Confirma la dirección.', requestedBy: 'admin', idempotencyKey: 'request-key-4', sendEmail });
    expect(result.delivery.status).toBe('failed');
    expect(records.get('applications/application-1')?.data).toMatchObject({ status: 'needs_info', informationRequest: { message: 'Confirma la dirección.' } });
  });

  it('reminds with the same pending message without changing the application status', async () => {
    const sendEmail = vi.fn().mockResolvedValue({ sent: true });
    const { db, records } = memoryDb({ 'applications/application-1': { ...application, status: 'needs_info', informationRequest: { message: 'Confirma la dirección.', requestedAt: new Date(), status: 'pending', version: 2 } } });
    await requestApplicationInformation({ db, applicationId: 'application-1', action: 'remind', requestedBy: 'admin', idempotencyKey: 'reminder-key-1', sendEmail });
    expect(records.get('applications/application-1')?.data).toMatchObject({ status: 'needs_info', informationRequest: { message: 'Confirma la dirección.', version: 2 } });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ message: 'Confirma la dirección.' }));
  });
});
