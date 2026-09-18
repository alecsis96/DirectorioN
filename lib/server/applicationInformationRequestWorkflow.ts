import { getAdminFirestore } from './firebaseAdmin';
import { sendApplicationInformationRequestEmail } from './applicationInformationRequestEmail';

type Db = ReturnType<typeof getAdminFirestore>;
type InformationRequest = { message: string; requestedAt: Date; status: 'pending'; version: number };

export type ApplicationInformationDelivery = {
  status: 'sent' | 'skipped' | 'failed';
  skipReason?: 'missing_application_email';
};

function validId(value: string, field: string) {
  const normalized = value.trim();
  if (!normalized || normalized.length > 128 || normalized.includes('/')) throw new Error(`${field}_INVALID`);
  return normalized;
}

function validEmail(value: unknown): string | null {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function applicationName(application: Record<string, unknown>) {
  const business = application.business && typeof application.business === 'object' ? application.business as Record<string, unknown> : application;
  return typeof business.businessName === 'string' && business.businessName.trim() ? business.businessName.trim() : 'tu negocio';
}

export async function requestApplicationInformation(input: {
  db?: Db;
  applicationId: string;
  message?: string;
  action: 'request' | 'remind';
  requestedBy: string;
  idempotencyKey: string;
  now?: Date;
  sendEmail?: typeof sendApplicationInformationRequestEmail;
}): Promise<{ status: 'needs_info'; informationRequest: InformationRequest; delivery: ApplicationInformationDelivery }> {
  const db = input.db ?? getAdminFirestore();
  const applicationId = validId(input.applicationId, 'APPLICATION_ID');
  const idempotencyKey = validId(input.idempotencyKey, 'IDEMPOTENCY_KEY');
  const now = input.now ?? new Date();
  const applicationRef = db.collection('applications').doc(applicationId);
  const prepared = await db.runTransaction(async (transaction: any) => {
    const applicationSnapshot = await transaction.get(applicationRef);
    if (!applicationSnapshot.exists) throw new Error('APPLICATION_NOT_FOUND');
    const application = applicationSnapshot.data() as Record<string, unknown>;
    const existing = application.informationRequest && typeof application.informationRequest === 'object'
      ? application.informationRequest as Record<string, unknown> : null;
    let informationRequest: InformationRequest;

    if (input.action === 'request') {
      if (!['submitted', 'pending', 'solicitud'].includes(String(application.status))) throw new Error('APPLICATION_NOT_NEW');
      const message = typeof input.message === 'string' ? input.message.trim() : '';
      if (!message || message.length > 1000) throw new Error('INFORMATION_MESSAGE_INVALID');
      const version = Math.max(0, Number(existing?.version) || 0) + 1;
      informationRequest = { message, requestedAt: now, status: 'pending', version };
      transaction.update(applicationRef, { status: 'needs_info', informationRequest, updatedAt: now });
    } else {
      if (application.status !== 'needs_info' || !existing || existing.status !== 'pending' || typeof existing.message !== 'string') {
        throw new Error('INFORMATION_REQUEST_NOT_PENDING');
      }
      const requestedAt = existing.requestedAt as { toDate?: () => Date } | undefined;
      informationRequest = {
        message: existing.message,
        requestedAt: requestedAt?.toDate?.() ?? now,
        status: 'pending',
        version: Math.max(1, Number(existing.version) || 1),
      };
    }

    const kind = input.action === 'request' ? 'request' : 'reminder';
    const deliveryRef = db.collection('notificationDeliveries').doc(`application-information-${kind}-${applicationId}-${informationRequest.version}-${idempotencyKey}`);
    const deliverySnapshot = await transaction.get(deliveryRef);
    const existingDelivery = deliverySnapshot.exists ? deliverySnapshot.data() as Record<string, unknown> : null;
    const alreadyPrepared = Boolean(existingDelivery) && ['sent', 'skipped', 'failed'].includes(String(existingDelivery?.status));
    if (!deliverySnapshot.exists) {
      transaction.create(deliveryRef, {
        kind: 'application_information_request', status: 'pending', applicationId, requestVersion: informationRequest!.version,
        requestedBy: input.requestedBy, createdAt: now, updatedAt: now,
      });
    }
    return { application, informationRequest, deliveryRef, alreadyPrepared, existingDelivery };
  });

  if (prepared.alreadyPrepared) {
    const status = prepared.existingDelivery?.status;
    return {
      status: 'needs_info', informationRequest: prepared.informationRequest,
      delivery: status === 'skipped' ? { status, skipReason: 'missing_application_email' } : status === 'failed' ? { status } : { status: 'sent' },
    };
  }

  // Both fields live on the application record; business contact fields are never a fallback.
  const recipient = validEmail(prepared.application.ownerEmail ?? prepared.application.email);
  if (!recipient) {
    await prepared.deliveryRef.set({ status: 'skipped', skipReason: 'missing_application_email', completedAt: now, updatedAt: now }, { merge: true });
    return { status: 'needs_info', informationRequest: prepared.informationRequest, delivery: { status: 'skipped', skipReason: 'missing_application_email' } };
  }

  const result = await (input.sendEmail ?? sendApplicationInformationRequestEmail)({
    to: recipient,
    applicantName: typeof prepared.application.ownerName === 'string' ? prepared.application.ownerName : undefined,
    businessName: applicationName(prepared.application),
    message: prepared.informationRequest.message,
  });
  const delivery: ApplicationInformationDelivery = result.sent ? { status: 'sent' } : { status: 'failed' };
  await prepared.deliveryRef.set({ status: delivery.status, ...(result.failureReason ? { failureReason: result.failureReason } : {}), completedAt: now, updatedAt: now }, { merge: true });
  return { status: 'needs_info', informationRequest: prepared.informationRequest, delivery };
}
