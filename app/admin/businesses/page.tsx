import AdminBusinessesOperations, { type AdminBusinessRecord } from '../../../components/admin/businesses/AdminBusinessesOperations';
import { getAdminFirestore } from '../../../lib/server/firebaseAdmin';
import { requireAdminPage } from '../../../lib/server/adminPageAuthorization';

import { getAdminBusinessOrigin } from '../../../lib/adminBusinessOrigin';

export const dynamic = 'force-dynamic';

function timestamp(value: any): string | null {
  if (value?.toDate) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'string' ? value : null;
}

async function fetchBusinesses(): Promise<AdminBusinessRecord[]> {
  const snapshot = await getAdminFirestore().collection('businesses').get();
  return snapshot.docs.map(doc => {
    const data = doc.data();
    return {
      id: doc.id,
      origin: getAdminBusinessOrigin(data),
      fromMapsSearch: data.reviewGroup === 'maps_selection' || data.discoverySource === 'maps_search',
      name: data.businessName || data.name || 'Sin nombre',
      category: data.categoryName || data.category || null,
      contact: data.phone || data.WhatsApp || data.whatsapp || data.contactEmail || null,
      commercialPhone: typeof data.phone === 'string' ? data.phone : null,
      commercialWhatsapp: typeof data.WhatsApp === 'string' ? data.WhatsApp : typeof data.whatsapp === 'string' ? data.whatsapp : null,
      Facebook: typeof data.Facebook === 'string' ? data.Facebook : typeof data.facebook === 'string' ? data.facebook : null,
      facebookPublicVerified: data.facebookPublicVerified === true,
      description: data.description || null,
      location: data.address || data.location?.address || data.colonia || null,
      hours: data.hours || null,
      hasOwner: typeof data.ownerId === 'string' && data.ownerId.length > 0,
      responsiblePhone: data.contactPhone || data.ownerPhone || null,
      reviewChangesRequest: data.reviewChangesRequest && typeof data.reviewChangesRequest === 'object' ? {
        status: data.reviewChangesRequest.status === 'pending' ? ('pending' as const) : ('resolved' as const),
        message: typeof data.reviewChangesRequest.message === 'string' ? data.reviewChangesRequest.message : '',
        requestedAt: timestamp(data.reviewChangesRequest.requestedAt),
        reviewVersion: typeof data.reviewChangesRequest.reviewVersion === 'number' ? data.reviewChangesRequest.reviewVersion : null,
      } : null,
      businessStatus: data.businessStatus || (data.status === 'published' ? 'published' : 'draft'),
      isActive: data.isActive !== false,
      adminStatus: data.adminStatus || null,
      submittedAt: timestamp(data.submittedForReviewAt || data.updatedAt || data.createdAt),
      updatedAt: timestamp(data.updatedAt || data.createdAt),
      createdAt: timestamp(data.createdAt),
      reviewSubmittedAt: timestamp(data.submittedForReviewAt),
    };
  }).filter(business => business.businessStatus !== 'deleted' && business.adminStatus !== 'deleted')
    .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
}

export default async function AdminBusinessesPage() {
  await requireAdminPage('/admin/businesses');
  return <AdminBusinessesOperations businesses={await fetchBusinesses()} />;
}
