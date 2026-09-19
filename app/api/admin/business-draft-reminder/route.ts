import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthorizationError, assertRevocationCheckedAdminToken, extractBearerToken } from '@/lib/server/authorization';
import { remindBusinessDraft } from '@/lib/server/businessDraftReminder';

const Schema = z.object({ businessId: z.string().trim().min(1).max(128), idempotencyKey: z.string().trim().min(8).max(128) }).strict();

export async function POST(request: NextRequest) {
  try {
    const admin = await assertRevocationCheckedAdminToken(extractBearerToken(request.headers));
    const body = Schema.safeParse(await request.json());
    if (!body.success) return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
    const result = await remindBusinessDraft({ ...body.data, requestedBy: admin.uid });
    return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    const code = error instanceof Error ? error.message : '';
    if (['BUSINESS_NOT_FOUND', 'BUSINESS_NOT_DRAFT'].includes(code)) return NextResponse.json({ error: 'El negocio ya no está disponible como borrador.' }, { status: 409 });
    console.error('[business-draft-reminder] failed', { code });
    return NextResponse.json({ error: 'No se pudo preparar el recordatorio.' }, { status: 500 });
  }
}
