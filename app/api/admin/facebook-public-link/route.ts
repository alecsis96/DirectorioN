import { NextResponse, type NextRequest } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { AuthorizationError, assertRevocationCheckedAdminToken, extractBearerToken } from '@/lib/server/authorization';
import { getAdminFirestore } from '@/lib/server/firebaseAdmin';
import { normalizeFacebookPageUrl } from '@/lib/facebookPublicLink';

const Schema = z.object({ businessId: z.string().trim().min(1).max(128), verified: z.boolean() }).strict();

export async function POST(request: NextRequest) {
  try {
    const admin = await assertRevocationCheckedAdminToken(extractBearerToken(request.headers));
    const parsed = Schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
    const { businessId, verified } = parsed.data;
    const ref = getAdminFirestore().doc(`businesses/${businessId}`);
    await getAdminFirestore().runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new Error('BUSINESS_NOT_FOUND');
      const data = snapshot.data() || {};
      const normalized = normalizeFacebookPageUrl(data.Facebook ?? data.facebook);
      const isPublished = data.businessStatus === 'published' || data.status === 'published';
      if (verified && (!normalized || !isPublished)) throw new Error('FACEBOOK_LINK_NOT_ELIGIBLE');
      transaction.update(ref, {
        facebookPublicVerified: verified,
        ...(verified ? {
          facebookPublicVerifiedAt: FieldValue.serverTimestamp(),
          facebookPublicVerifiedBy: admin.uid,
        } : {}),
      });
    });
    return NextResponse.json({ ok: true, facebookPublicVerified: verified }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    const code = error instanceof Error ? error.message : '';
    if (code === 'BUSINESS_NOT_FOUND') return NextResponse.json({ error: 'El negocio ya no está disponible.' }, { status: 404 });
    if (code === 'FACEBOOK_LINK_NOT_ELIGIBLE') return NextResponse.json({ error: 'Se requiere un enlace Facebook válido y un negocio publicado.' }, { status: 409 });
    console.error('[facebook-public-link] failed', { code });
    return NextResponse.json({ error: 'No se pudo actualizar la visibilidad del enlace.' }, { status: 500 });
  }
}
