import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminFirestore } from '../../../../lib/server/firebaseAdmin';
import { appRateLimit } from '../../../../lib/appRateLimit';
import {
  AuthorizationError,
  extractBearerToken,
  isAdminIdentity,
  verifyIdTokenOrThrow,
} from '../../../../lib/server/authorization';

type Params = {
  email: string;
};

const limiter = appRateLimit({ interval: 60000, uniqueTokenPerInterval: 10 });

const normalizeEmail = (value: string | undefined) => {
  if (!value) return '';
  return value.trim().toLowerCase();
};

const serializeDate = (value: any) => {
  if (!value) return null;
  if (typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return null;
};

const serializeInformationRequest = (value: unknown) => {
  if (!value || typeof value !== 'object') return null;
  const request = value as Record<string, unknown>;
  if (request.status !== 'pending' || typeof request.message !== 'string') return null;
  return { status: 'pending', message: request.message };
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<Params> },
) {
  const rate = limiter.check(_request, 10);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Demasiadas solicitudes. Intenta más tarde.' },
      {
        status: 429,
        headers: {
          'X-RateLimit-Limit': '10',
          'X-RateLimit-Remaining': rate.remaining.toString(),
          'X-RateLimit-Reset': rate.resetSeconds.toString(),
          'Retry-After': rate.retryAfterSeconds.toString(),
        },
      }
    );
  }

  const resolvedParams = await context.params;
  const rawEmail = resolvedParams?.email ? decodeURIComponent(resolvedParams.email) : '';
  const email = normalizeEmail(rawEmail);
  if (!email || !email.includes('@')) {
    return NextResponse.json(
      { error: 'Email inválido' },
      { status: 400 },
    );
  }

  try {
    const decoded = await verifyIdTokenOrThrow(extractBearerToken(_request.headers));

    const requesterEmail = normalizeEmail(decoded.email);
    const isAdmin = isAdminIdentity(decoded);
    if (!isAdmin && requesterEmail !== email) {
      return NextResponse.json(
        { error: 'Acceso denegado' },
        { status: 403 },
      );
    }

    const db = getAdminFirestore();
    // Un usuario normal obtiene su application v1 por UID. El email sólo filtra
    // búsquedas administrativas y nunca concede acceso por sí mismo.
    const applicationsPromise = isAdmin
      ? db
          .collection('applications')
          .where('ownerEmail', '==', email)
          .orderBy('createdAt', 'desc')
          .get()
      : db.collection('applications').doc(decoded.uid).get();
    const businessesQuery = isAdmin
      ? db.collection('businesses').where('ownerEmail', '==', email).orderBy('createdAt', 'desc')
      : db.collection('businesses').where('ownerId', '==', decoded.uid).orderBy('createdAt', 'desc');

    const [applicationsSnap, businessesSnap] = await Promise.all([
      applicationsPromise,
      businessesQuery.get(),
    ]);

    const applicationDocs = 'docs' in applicationsSnap
      ? applicationsSnap.docs
      : applicationsSnap.exists
        ? [applicationsSnap]
        : [];
    const applications = applicationDocs.map((doc) => {
      const data = doc.data() as Record<string, any>;
      return {
        id: doc.id,
        businessName: data.businessName || data.name || 'Negocio sin nombre',
        status: data.status || 'pending',
        businessStatus: data.businessStatus,
        applicationStatus: data.applicationStatus,
        informationRequest: serializeInformationRequest(data.informationRequest),
        rejectionReason: typeof data.rejectionReason === 'string' ? data.rejectionReason : undefined,
        createdAt: serializeDate(data.createdAt),
        type: 'application' as const,
      };
    });

    const businesses = businessesSnap.docs.map((doc) => {
      const data = doc.data() as Record<string, any>;
      return {
        id: doc.id,
        businessName: data.businessName || data.name || 'Negocio sin nombre',
        status: data.status || 'draft',
        businessStatus: data.businessStatus || data.status || 'draft',
        applicationStatus: data.applicationStatus,
        informationRequest: serializeInformationRequest(data.informationRequest),
        rejectionReason: typeof data.rejectionReason === 'string' ? data.rejectionReason : undefined,
        isPublishReady: data.isPublishReady === true,
        createdAt: serializeDate(data.createdAt),
        type: 'business' as const,
      };
    });

    const items = [...applications, ...businesses].sort((a, b) => {
      const timeA = a.createdAt ? Date.parse(a.createdAt) : 0;
      const timeB = b.createdAt ? Date.parse(b.createdAt) : 0;
      return timeB - timeA;
    });

    return NextResponse.json({ items });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[api/solicitud/[email]] error', error);
    return NextResponse.json(
      { error: 'No se pudieron obtener las solicitudes' },
      { status: 500 },
    );
  }
}
