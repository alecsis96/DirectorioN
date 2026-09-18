import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { extractBearerToken, AuthorizationError, assertRevocationCheckedAdminToken } from '@/lib/server/authorization';
import { requestApplicationInformation } from '@/lib/server/applicationInformationRequestWorkflow';

const RequestSchema = z.object({
  applicationId: z.string().trim().min(1).max(128),
  action: z.enum(['request', 'remind']),
  message: z.string().trim().min(1).max(1000).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
}).strict().superRefine((value, context) => {
  if (value.action === 'request' && !value.message) context.addIssue({ code: 'custom', path: ['message'], message: 'MESSAGE_REQUIRED' });
});

export async function POST(request: NextRequest) {
  try {
    const admin = await assertRevocationCheckedAdminToken(extractBearerToken(request.headers));
    const body = RequestSchema.safeParse(await request.json());
    if (!body.success) return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
    const result = await requestApplicationInformation({ ...body.data, requestedBy: admin.uid });
    return NextResponse.json({ ok: true, status: result.status, informationRequest: result.informationRequest, delivery: result.delivery }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    const code = error instanceof Error ? error.message : '';
    if (['APPLICATION_NOT_FOUND', 'APPLICATION_NOT_NEW', 'INFORMATION_REQUEST_NOT_PENDING', 'INFORMATION_MESSAGE_INVALID'].includes(code)) {
      return NextResponse.json({ error: 'La solicitud ya no está disponible para esta acción.' }, { status: 409 });
    }
    console.error('[application-information-request] failed', { code });
    return NextResponse.json({ error: 'No se pudo guardar la solicitud de información.' }, { status: 500 });
  }
}
