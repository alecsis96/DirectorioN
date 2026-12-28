import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { appRateLimit } from '@/lib/appRateLimit';
import { BUSINESS_IMAGE_KINDS, BUSINESS_IMAGE_LIMIT, validateBusinessImage } from '@/lib/businessMedia';
import { isPublicBusinessId } from '@/lib/publicBusinessLookup';
import { AuthorizationError, extractBearerToken, verifyRevocationCheckedIdTokenOrThrow } from '@/lib/server/authorization';
import { BusinessMediaError, detachBusinessImage, saveBusinessImage } from '@/lib/server/businessMedia';

export const runtime = 'nodejs';
export const maxDuration = 30;

const limiter = appRateLimit({ interval: 60_000, uniqueTokenPerInterval: 20, scope: 'business-media' });
const targetSchema = z.object({ businessId: z.string().refine(isPublicBusinessId), kind: z.enum(BUSINESS_IMAGE_KINDS) });
const referenceSchema = z.object({ url: z.string().min(1).max(1200), publicId: z.string().max(300) }).strict();
const headers = { 'Cache-Control': 'no-store' };

async function readBody(request: Request, byteLimit: number, oversizedMessage: string) {
  if (Number(request.headers.get('content-length')) > byteLimit) throw new BusinessMediaError(413, oversizedMessage);
  const reader = request.body?.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > byteLimit) {
        void reader.cancel().catch(() => {});
        throw new BusinessMediaError(413, oversizedMessage);
      }
      chunks.push(Uint8Array.from(value));
    }
  } finally {
    reader?.releaseLock();
  }
  return new Blob(chunks, { type: request.headers.get('content-type') ?? '' });
}

async function verifyImageType(file: Blob) {
  const signature = Buffer.from(await file.slice(0, 12).arrayBuffer());
  if (file.type === 'image/jpeg' && signature.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return;
  if (file.type === 'image/png' && signature.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return;
  if (file.type === 'image/webp' && signature.toString('ascii', 0, 4) === 'RIFF' &&
      signature.toString('ascii', 8, 12) === 'WEBP') return;
  if (file.type === 'image/gif' && ['GIF87a', 'GIF89a'].includes(signature.toString('ascii', 0, 6))) return;
  throw new BusinessMediaError(415, 'El contenido del archivo no coincide con el formato de imagen.');
}

async function handle(request: NextRequest, upload: boolean) {
  const rate = limiter.check(request);
  if (!rate.allowed) {
    return NextResponse.json({ error: 'Demasiadas solicitudes.' }, {
      status: 429, headers: { ...headers, 'Retry-After': String(rate.retryAfterSeconds) },
    });
  }
  try {
    const actor = await verifyRevocationCheckedIdTokenOrThrow(extractBearerToken(request.headers));
    const params = request.nextUrl.searchParams;
    const target = targetSchema.safeParse({ businessId: params.get('businessId'), kind: params.get('kind') });
    if (!target.success) throw new BusinessMediaError(400, 'Solicitud de imagen inválida.');

    if (upload) {
      const file = await readBody(request, BUSINESS_IMAGE_LIMIT, 'La imagen no debe superar 4 MB.');
      const validation = validateBusinessImage(file, target.data.kind);
      if (validation) throw new BusinessMediaError(415, validation);
      await verifyImageType(file);
      return NextResponse.json(await saveBusinessImage(target.data, actor, file), { headers });
    }

    const body = await readBody(request, 2048, 'Referencia de imagen demasiado larga.');
    const reference = referenceSchema.safeParse(await body.text().then((raw) => {
      try { return JSON.parse(raw); } catch { return null; }
    }));
    if (!reference.success) throw new BusinessMediaError(400, 'Referencia de imagen inválida.');
    return NextResponse.json(await detachBusinessImage(target.data, actor, reference.data), { headers });
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof BusinessMediaError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers });
    }
    console.error('[business-media] request failed');
    return NextResponse.json({ error: 'No se pudo actualizar la imagen.' }, { status: 500, headers });
  }
}

export const POST = (request: NextRequest) => handle(request, true);
export const DELETE = (request: NextRequest) => handle(request, false);
