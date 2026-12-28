import { NextRequest, NextResponse } from 'next/server';
import { appRateLimit } from '@/lib/appRateLimit';
import { getPublicBusinessesById, getPublicBusinessSuggestions } from '@/lib/server/publicBusinessData';
import {
  isPublicBusinessId,
  PUBLIC_BUSINESS_BATCH_SIZE,
  PUBLIC_BUSINESS_QUERY_MAX_LENGTH,
} from '@/lib/publicBusinessLookup';

export const runtime = 'nodejs';
export const maxDuration = 10;

const limiter = appRateLimit({ interval: 60_000, uniqueTokenPerInterval: 60, scope: 'public-businesses' });
const headers = { 'Cache-Control': 'no-store' };

export async function GET(request: NextRequest) {
  const rate = limiter.check(request);
  if (!rate.allowed) {
    return NextResponse.json({ error: 'Demasiadas solicitudes.' }, {
      status: 429,
      headers: { ...headers, 'Retry-After': String(rate.retryAfterSeconds) },
    });
  }

  const search = request.nextUrl.searchParams;
  const ids = search.getAll('id');
  const queries = search.getAll('q');
  const query = queries[0]?.trim().toLowerCase();
  const validIds = ids.length > 0 && ids.length <= PUBLIC_BUSINESS_BATCH_SIZE && ids.every(isPublicBusinessId);
  const validQuery = queries.length === 1 && query && query.length >= 2 && query.length <= PUBLIC_BUSINESS_QUERY_MAX_LENGTH;
  const validRequest = (validIds && queries.length === 0) || (validQuery && ids.length === 0);
  if (!validRequest || request.nextUrl.search.length > 4096 || [...search.keys()].some((key) => key !== 'id' && key !== 'q')) {
    return NextResponse.json({ error: 'Consulta inválida.' }, { status: 400, headers });
  }

  try {
    if (query) {
      const suggestions = await getPublicBusinessSuggestions(query);
      return NextResponse.json({ suggestions }, { headers });
    }

    const businesses = await getPublicBusinessesById([...new Set(ids)]);
    return NextResponse.json({ businesses }, { headers });
  } catch {
    return NextResponse.json({ error: 'No se pudieron cargar los negocios.' }, { status: 503, headers });
  }
}
