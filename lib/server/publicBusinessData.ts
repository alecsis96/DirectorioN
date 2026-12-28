import 'server-only';

import { isVisible } from '../businessHelpers';
import { isPublicBusinessId, type PublicBusinessSuggestion } from '../publicBusinessLookup';
import type { PublicBusiness } from '../../types/business';
import { normalizeBusiness } from './businessData';
import { getAdminFirestore } from './firebaseAdmin';

const SUGGESTIONS_SCAN_LIMIT = 200;
const SUGGESTIONS_TTL_MS = 60_000;
let suggestionsCache: { expiresAt: number; records: Promise<PublicBusinessSuggestion[]> } | undefined;

function projectVisibleBusiness(id: string, data: FirebaseFirestore.DocumentData | undefined): PublicBusiness | null {
  return data && isVisible(data) ? normalizeBusiness(data, id) : null;
}

export async function getPublicBusiness(id: string): Promise<PublicBusiness | null> {
  if (!isPublicBusinessId(id)) return null;
  const document = await getAdminFirestore().collection('businesses').doc(id).get();
  return projectVisibleBusiness(document.id, document.data());
}

export async function getPublicBusinessesById(ids: string[]): Promise<PublicBusiness[]> {
  if (!ids.length) return [];
  const db = getAdminFirestore();
  const collection = db.collection('businesses');
  const documents = await db.getAll(...ids.map((id) => collection.doc(id)));

  return documents.flatMap((document) => {
    const business = projectVisibleBusiness(document.id, document.data());
    return business ? [business] : [];
  });
}

async function readSuggestionRecords(): Promise<PublicBusinessSuggestion[]> {
  const snapshot = await getAdminFirestore().collection('businesses')
    .where('businessStatus', '==', 'published')
    .select('businessStatus', 'adminStatus', 'visibility', 'isActive',
      'name', 'businessName', 'Nombre', 'category', 'categoryId', 'categoryName', 'categoria')
    .limit(SUGGESTIONS_SCAN_LIMIT)
    .get();

  return snapshot.docs.flatMap((document) => {
    const business = projectVisibleBusiness(document.id, document.data());
    return business ? [{ id: business.id, name: business.name, category: business.category }] : [];
  });
}

export async function getPublicBusinessSuggestions(query: string): Promise<PublicBusinessSuggestion[]> {
  if (!suggestionsCache || suggestionsCache.expiresAt <= Date.now()) {
    const records = readSuggestionRecords().catch((error) => {
      if (suggestionsCache?.records === records) suggestionsCache = undefined;
      throw error;
    });
    suggestionsCache = { expiresAt: Date.now() + SUGGESTIONS_TTL_MS, records };
  }

  return (await suggestionsCache.records)
    .filter((business) => business.name.toLowerCase().includes(query))
    .slice(0, 3);
}
