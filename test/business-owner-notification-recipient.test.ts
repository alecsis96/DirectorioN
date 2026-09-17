import { describe, expect, it, vi } from 'vitest';
import { resolveBusinessOwnerNotificationRecipient } from '../lib/server/businessOwnerNotificationRecipient';

function database(documents: Record<string, Record<string, unknown>>) {
  return {
    doc: (path: string) => ({
      get: async () => {
        const data = documents[path];
        return { exists: Boolean(data), data: () => data };
      },
    }),
  };
}

describe('business owner notification recipient', () => {
  it('uses the current Firebase owner email and never business.ownerEmail as its authority', async () => {
    const auth = { getUser: vi.fn(async () => ({ email: 'current-owner@example.test' })) };
    const recipient = await resolveBusinessOwnerNotificationRecipient({
      db: database({}) as any,
      auth: auth as any,
      businessId: 'b1',
      business: { ownerId: 'owner-1', ownerEmail: 'stale@example.test', contactEmail: 'public@example.test' },
    });
    expect(recipient).toEqual({ email: 'current-owner@example.test', source: 'firebase_auth' });
    expect(auth.getUser).toHaveBeenCalledWith('owner-1');
  });

  it('falls back only to the approved application canonically linked to the business', async () => {
    const recipient = await resolveBusinessOwnerNotificationRecipient({
      db: database({ 'applications/a1': { status: 'approved', businessId: 'b1', ownerEmail: 'app-owner@example.test' } }) as any,
      auth: { getUser: vi.fn(async () => ({ email: undefined })) } as any,
      businessId: 'b1',
      business: { ownerId: 'owner-1', sourceApplicationId: 'a1' },
    });
    expect(recipient).toEqual({ email: 'app-owner@example.test', source: 'approved_application' });
  });

  it('does not use an unlinked application or public business contact as an owner identity', async () => {
    const recipient = await resolveBusinessOwnerNotificationRecipient({
      db: database({ 'applications/a1': { status: 'approved', businessId: 'other-business', ownerEmail: 'other@example.test' } }) as any,
      auth: { getUser: vi.fn(async () => ({ email: undefined })) } as any,
      businessId: 'b1',
      business: { ownerId: 'owner-1', sourceApplicationId: 'a1', contactEmail: 'public@example.test', emailContact: 'public2@example.test' },
    });
    expect(recipient).toEqual({ source: 'missing' });
  });

  it('returns missing when neither the owner identity nor a trusted application has an email', async () => {
    const recipient = await resolveBusinessOwnerNotificationRecipient({
      db: database({ 'applications/a1': { status: 'approved', businessId: 'b1' } }) as any,
      auth: { getUser: vi.fn(async () => ({ email: undefined })) } as any,
      businessId: 'b1',
      business: { ownerId: 'owner-1', sourceApplicationId: 'a1', contactEmail: 'public@example.test' },
    });
    expect(recipient).toEqual({ source: 'missing' });
  });
});
