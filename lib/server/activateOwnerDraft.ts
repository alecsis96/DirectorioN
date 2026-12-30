import { createHash } from 'node:crypto';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { ApplicationV2Schema } from '../applications/applicationV2';
import { isAdminIdentity } from './authorization';
import { buildOwnerlessBusiness } from './applicationV2Approval';
import { getAdminFirestore } from './firebaseAdmin';

export const OWNER_DRAFT_FOLIO = /^YJG-\d{4}-[2-9A-HJ-NP-Z]{10}$/;

type Result = { status: 'ready'; businessId: string } | { status: 'review' | 'pending' | 'unavailable' };

export async function activateOwnerDraft(
  folio: string,
  actor: DecodedIdToken,
  db?: ReturnType<typeof getAdminFirestore>,
): Promise<Result> {
  if (!actor.email_verified || !actor.email || isAdminIdentity(actor) || !OWNER_DRAFT_FOLIO.test(folio)) {
    return { status: 'unavailable' };
  }
  const firestore = db ?? getAdminFirestore();
  const matches = await firestore.collection('applications').where('publicReference', '==', folio).limit(2).get();
  if (matches.size !== 1) return { status: 'unavailable' };
  const ref = matches.docs[0].ref;

  return firestore.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    const parsed = ApplicationV2Schema.safeParse(snapshot.data());
    if (!parsed.success || parsed.data.publicReference !== folio ||
        parsed.data.ownerEmail !== actor.email!.trim().toLowerCase()) {
      return { status: 'unavailable' };
    }
    const application = parsed.data;
    if (application.businessId) {
      const existing = await transaction.get(firestore.collection('businesses').doc(application.businessId));
      return existing.get('ownerId') === actor.uid && existing.get('sourceApplicationId') === ref.id
        ? { status: 'ready', businessId: existing.id } : { status: 'review' };
    }
    if (application.status !== 'submitted') return { status: 'review' };

    const risk = await transaction.get(firestore.collection('applicationRiskAssessments').doc(ref.id));
    if (!risk.exists) return { status: 'pending' };
    const assessment = risk.data();
    if (assessment?.applicationId !== ref.id || assessment.evaluatorVersion !== 1 ||
        assessment.riskLevel !== 'low' || assessment.riskScore !== 0 ||
        !Array.isArray(assessment.signals) || assessment.signals.length !== 0) return { status: 'review' };

    const name = application.business.businessName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (name.length < 3) return { status: 'review' };
    const nameGuard = firestore.collection('ownerDraftNameGuards').doc(createHash('sha256').update(name).digest('hex'));
    if ((await transaction.get(nameGuard)).exists) return { status: 'review' };

    const business = firestore.collection('businesses').doc();
    const now = new Date();
    transaction.create(business, { ...buildOwnerlessBusiness(ref.id, application, now), ownerId: actor.uid });
    transaction.create(nameGuard, { businessId: business.id, createdAt: now });
    transaction.update(ref, { status: 'approved', businessId: business.id, draftActivatedBy: actor.uid, updatedAt: now });
    return { status: 'ready', businessId: business.id };
  });
}
