type FirestoreDb = ReturnType<typeof import('./firebaseAdmin').getAdminFirestore>;
type AdminAuth = ReturnType<typeof import('./firebaseAdmin').getAdminAuth>;

export type OwnerNotificationRecipient = {
  email?: string;
  source: 'firebase_auth' | 'approved_application' | 'missing';
};

function validEmail(value: unknown): string | undefined {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : undefined;
}

/**
 * Resolves a notification recipient without using business contact fields as
 * ownership evidence. This is server-only and never changes ownership data.
 */
export async function resolveBusinessOwnerNotificationRecipient(input: {
  db: FirestoreDb;
  auth: Pick<AdminAuth, 'getUser'>;
  businessId: string;
  business: Record<string, unknown>;
}): Promise<OwnerNotificationRecipient> {
  const ownerId = typeof input.business.ownerId === 'string' ? input.business.ownerId : '';
  if (ownerId) {
    try {
      const user = await input.auth.getUser(ownerId);
      const email = validEmail(user.email);
      if (email) return { email, source: 'firebase_auth' };
    } catch {
      // A removed or unavailable Firebase user may still have a canonical v2 application fallback.
    }
  }

  const applicationId = typeof input.business.sourceApplicationId === 'string'
    ? input.business.sourceApplicationId
    : '';
  if (!applicationId) return { source: 'missing' };

  const applicationSnap = await input.db.doc(`applications/${applicationId}`).get();
  if (!applicationSnap.exists) return { source: 'missing' };
  const application = applicationSnap.data() as Record<string, unknown>;
  if (application.status !== 'approved' || application.businessId !== input.businessId) {
    return { source: 'missing' };
  }

  const email = validEmail(application.ownerEmail);
  return email ? { email, source: 'approved_application' } : { source: 'missing' };
}
