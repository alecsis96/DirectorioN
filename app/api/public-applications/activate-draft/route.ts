import { NextResponse } from 'next/server';
import { z } from 'zod';
import { appRateLimit } from '../../../../lib/appRateLimit';
import { OWNER_DRAFT_ACTIVATION_ENABLED } from '../../../../lib/featureFlags';
import { activateOwnerDraft, OWNER_DRAFT_FOLIO } from '../../../../lib/server/activateOwnerDraft';
import { AuthorizationError, extractBearerToken, verifyRevocationCheckedIdTokenOrThrow } from '../../../../lib/server/authorization';

const schema = z.object({ folio: z.string().regex(OWNER_DRAFT_FOLIO) }).strict();
const limiter = appRateLimit({ interval: 60_000, uniqueTokenPerInterval: 6, scope: 'activate-owner-draft' });

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function readSmallBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let raw = '';
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return raw + decoder.decode();
      bytes += value.byteLength;
      if (bytes > 512) {
        await reader.cancel();
        return null;
      }
      raw += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  if (!OWNER_DRAFT_ACTIVATION_ENABLED) return reply({ status: 'unavailable' }, 404);
  if (!limiter.check(request).allowed) return reply({ status: 'unavailable' }, 429);
  try {
    const actor = await verifyRevocationCheckedIdTokenOrThrow(extractBearerToken(request.headers));
    const raw = await readSmallBody(request);
    if (raw === null) return reply({ status: 'unavailable' }, 413);
    const parsed = schema.safeParse(JSON.parse(raw));
    if (!parsed.success) return reply({ status: 'unavailable' }, 400);
    return reply(await activateOwnerDraft(parsed.data.folio, actor));
  } catch (error) {
    if (error instanceof AuthorizationError) return reply({ status: 'unavailable' }, error.status);
    if (error instanceof SyntaxError) return reply({ status: 'unavailable' }, 400);
    return reply({ status: 'unavailable' }, 500);
  }
}
