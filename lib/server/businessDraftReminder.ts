import { getAdminAuth, getAdminFirestore } from './firebaseAdmin';
import { resolveBusinessOwnerNotificationRecipient } from './businessOwnerNotificationRecipient';
import { sendBusinessDraftReminderEmail } from './businessCorrectionsEmail';

type Db = ReturnType<typeof getAdminFirestore>;
type DraftReminderStatus = { status: 'sent' | 'skipped' | 'failed'; skipReason?: 'missing_owner_email' };

function validId(value: string, field: string) {
  const normalized = value.trim();
  if (!normalized || normalized.length > 128 || normalized.includes('/')) throw new Error(`${field}_INVALID`);
  return normalized;
}

export async function remindBusinessDraft(input: {
  db?: Db;
  auth?: ReturnType<typeof getAdminAuth>;
  businessId: string;
  requestedBy: string;
  idempotencyKey: string;
  now?: Date;
  sendEmail?: typeof sendBusinessDraftReminderEmail;
}): Promise<{ kind: 'draft' | 'corrections'; delivery: DraftReminderStatus }> {
  const db = input.db ?? getAdminFirestore();
  const auth = input.auth ?? getAdminAuth();
  const businessId = validId(input.businessId, 'BUSINESS_ID');
  const key = validId(input.idempotencyKey, 'IDEMPOTENCY_KEY');
  const now = input.now ?? new Date();
  const businessRef = db.collection('businesses').doc(businessId);
  const prepared = await db.runTransaction(async (transaction: any) => {
    const businessSnap = await transaction.get(businessRef);
    if (!businessSnap.exists) throw new Error('BUSINESS_NOT_FOUND');
    const business = businessSnap.data() as Record<string, unknown>;
    if (business.businessStatus !== 'draft') throw new Error('BUSINESS_NOT_DRAFT');
    const changes = business.reviewChangesRequest && typeof business.reviewChangesRequest === 'object'
      ? business.reviewChangesRequest as Record<string, unknown> : null;
    const corrections = changes?.status === 'pending' && typeof changes.message === 'string' && changes.message.trim();
    const kind = corrections ? 'corrections' as const : 'draft' as const;
    const version = corrections ? Math.max(1, Number(changes?.reviewVersion) || 1) : 0;
    const deliveryRef = db.collection('notificationDeliveries').doc(`business-draft-reminder-${businessId}-${kind}-${version}-${key}`);
    const deliverySnap = await transaction.get(deliveryRef);
    const existing = deliverySnap.exists ? deliverySnap.data() as Record<string, unknown> : null;
    if (!deliverySnap.exists) transaction.create(deliveryRef, {
      source: 'business-draft-reminder', channel: 'email', businessId, kind, reviewVersion: version,
      status: 'processing', requestedBy: input.requestedBy, createdAt: now,
    });
    return { business, kind, corrections: corrections || undefined, deliveryRef, existing };
  });

  if (prepared.existing && ['sent', 'skipped', 'failed'].includes(String(prepared.existing.status))) {
    const status = prepared.existing.status;
    return { kind: prepared.kind, delivery: status === 'skipped' ? { status, skipReason: 'missing_owner_email' } : status === 'failed' ? { status } : { status: 'sent' } };
  }
  const recipient = await resolveBusinessOwnerNotificationRecipient({ db, auth, businessId, business: prepared.business });
  if (!recipient.email) {
    await prepared.deliveryRef.set({ status: 'skipped', skipReason: 'missing_owner_email', completedAt: now }, { merge: true });
    return { kind: prepared.kind, delivery: { status: 'skipped', skipReason: 'missing_owner_email' } };
  }
  try {
    const result = await (input.sendEmail ?? sendBusinessDraftReminderEmail)({
      to: recipient.email, businessId,
      businessName: typeof prepared.business.name === 'string' ? prepared.business.name : typeof prepared.business.businessName === 'string' ? prepared.business.businessName : 'Tu negocio',
      ownerName: typeof prepared.business.ownerName === 'string' ? prepared.business.ownerName : undefined,
      correctionsMessage: prepared.corrections,
    });
    const delivery: DraftReminderStatus = result.sent ? { status: 'sent' } : { status: 'failed' };
    await prepared.deliveryRef.set({ status: delivery.status, ...(result.failureReason ? { failureReason: result.failureReason } : {}), completedAt: now }, { merge: true });
    return { kind: prepared.kind, delivery };
  } catch {
    await prepared.deliveryRef.set({ status: 'failed', failureReason: 'smtp_unknown', completedAt: now }, { merge: true }).catch(() => undefined);
    return { kind: prepared.kind, delivery: { status: 'failed' } };
  }
}
