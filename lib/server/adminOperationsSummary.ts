import { getAdminFirestore } from './firebaseAdmin';

export type AdminOperationsSummary = {
  newApplications: number;
  needsInfoApplications: number;
  businessesInReview: number;
  publishedBusinesses: number;
  pausedBusinesses: number;
  draftBusinesses: number;
};

async function count(collection: 'applications' | 'businesses', field: string, value: unknown | unknown[]) {
  const db = getAdminFirestore();
  const query = Array.isArray(value)
    ? db.collection(collection).where(field, 'in', value)
    : db.collection(collection).where(field, '==', value);
  const snapshot = await query.count().get();
  return snapshot.data().count;
}

async function countPausedBusinesses() {
  const snapshot = await getAdminFirestore()
    .collection('businesses')
    .where('businessStatus', '==', 'published')
    .where('isActive', '==', false)
    .count()
    .get();
  return snapshot.data().count;
}

/** Small, aggregate-only read model for the administrative home. */
export async function getAdminOperationsSummary(): Promise<AdminOperationsSummary> {
  const [newApplications, needsInfoApplications, businessesInReview, publishedTotal, pausedBusinesses, draftBusinesses] = await Promise.all([
    count('applications', 'status', ['submitted', 'pending', 'solicitud']),
    count('applications', 'status', 'needs_info'),
    count('businesses', 'businessStatus', 'in_review'),
    count('businesses', 'businessStatus', 'published'),
    countPausedBusinesses(),
    count('businesses', 'businessStatus', 'draft'),
  ]);

  return {
    newApplications,
    needsInfoApplications,
    businessesInReview,
    // Historical documents without isActive have always been treated as active.
    publishedBusinesses: Math.max(0, publishedTotal - pausedBusinesses),
    pausedBusinesses,
    draftBusinesses,
  };
}
