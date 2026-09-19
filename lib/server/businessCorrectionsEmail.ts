import nodemailer from 'nodemailer';

export type BusinessCorrectionsEmailResult = {
  sent: boolean;
  failureReason?: 'missing_email_configuration' | 'smtp_auth_failed' | 'smtp_connection_failed' | 'smtp_timeout' | 'smtp_rejected' | 'smtp_unknown';
  diagnostic?: { errorCode?: string; responseCode?: number; command?: string };
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
}[character] || character));

function smtpFailure(error: unknown): NonNullable<BusinessCorrectionsEmailResult['failureReason']> {
  const details = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const code = typeof details.code === 'string' ? details.code.toUpperCase() : '';
  const responseCode = typeof details.responseCode === 'number' ? details.responseCode : undefined;
  const command = typeof details.command === 'string' ? details.command.toUpperCase() : '';
  if (code === 'EAUTH' || responseCode === 535 || command.startsWith('AUTH')) return 'smtp_auth_failed';
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT') return 'smtp_timeout';
  if (['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH', 'ECONNRESET', 'ESOCKET'].includes(code)) return 'smtp_connection_failed';
  if (code === 'EENVELOPE' || code === 'EMESSAGE' || (responseCode !== undefined && responseCode >= 400)) return 'smtp_rejected';
  return 'smtp_unknown';
}

function smtpDiagnostic(error: unknown): BusinessCorrectionsEmailResult['diagnostic'] {
  const details = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const errorCode = typeof details.code === 'string' && /^[A-Z0-9_/-]{1,80}$/i.test(details.code)
    ? details.code : undefined;
  const responseCode = typeof details.responseCode === 'number' && Number.isInteger(details.responseCode)
    ? details.responseCode : undefined;
  const command = typeof details.command === 'string' && /^[A-Z ]{1,40}$/i.test(details.command)
    ? details.command : undefined;
  return { ...(errorCode ? { errorCode } : {}), ...(responseCode !== undefined ? { responseCode } : {}), ...(command ? { command } : {}) };
}

export async function sendBusinessCorrectionsEmail(input: {
  to: string;
  businessId: string;
  businessName: string;
  ownerName?: string;
  message: string;
}): Promise<BusinessCorrectionsEmailResult> {
  const emailUser = process.env.EMAIL_USER;
  const emailPass = process.env.EMAIL_PASS;
  if (!emailUser || !emailPass) {
    return { sent: false, failureReason: 'missing_email_configuration' };
  }

  const dashboardUrl = `${process.env.NEXT_PUBLIC_BASE_URL || 'https://www.yajagon.com'}/dashboard/${encodeURIComponent(input.businessId)}`;
  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: emailUser, pass: emailPass },
    });
    await transporter.sendMail({
      from: `"YajaGon" <${emailUser}>`,
      to: input.to,
      subject: 'Tu negocio necesita algunos ajustes en YajaGon',
      html: `<!doctype html><html lang="es"><body style="font-family:Arial,sans-serif;color:#333;line-height:1.6"><h1>Necesita correcciones</h1><p>Hola ${escapeHtml(input.ownerName || 'usuario')},</p><p>Revisamos <strong>${escapeHtml(input.businessName)}</strong> y necesitamos algunos ajustes antes de publicarlo.</p><p><strong>Comentarios del revisor</strong></p><blockquote style="margin:16px 0;padding:12px 16px;border-left:4px solid #f59e0b;background:#fff7ed">${escapeHtml(input.message)}</blockquote><p><a href="${dashboardUrl}" style="display:inline-block;background:#d97706;color:white;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Corregir mi negocio</a></p></body></html>`,
    });
    return { sent: true };
  } catch (error) {
    return { sent: false, failureReason: smtpFailure(error), diagnostic: smtpDiagnostic(error) };
  }
}

/** Reminder for an existing draft. It shares the same server SMTP diagnostics as corrections. */
export async function sendBusinessDraftReminderEmail(input: {
  to: string;
  businessId: string;
  businessName: string;
  ownerName?: string;
  correctionsMessage?: string;
}): Promise<BusinessCorrectionsEmailResult> {
  const emailUser = process.env.EMAIL_USER;
  const emailPass = process.env.EMAIL_PASS;
  if (!emailUser || !emailPass) return { sent: false, failureReason: 'missing_email_configuration' };
  const dashboardUrl = `${process.env.NEXT_PUBLIC_BASE_URL || 'https://www.yajagon.com'}/dashboard/${encodeURIComponent(input.businessId)}`;
  const corrections = typeof input.correctionsMessage === 'string' && input.correctionsMessage.trim();
  try {
    const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: emailUser, pass: emailPass } });
    await transporter.sendMail({
      from: `"YajaGon" <${emailUser}>`, to: input.to,
      subject: corrections ? 'Recuerda corregir tu negocio en YajaGon' : 'Tu negocio todavía está en borrador en YajaGon',
      html: corrections
        ? `<!doctype html><html lang="es"><body style="font-family:Arial,sans-serif;color:#333;line-height:1.6"><p>Hola ${escapeHtml(input.ownerName || 'usuario')},</p><p>Tu negocio <strong>${escapeHtml(input.businessName)}</strong> necesita estos ajustes:</p><blockquote style="margin:16px 0;padding:12px 16px;border-left:4px solid #f59e0b;background:#fff7ed">${escapeHtml(input.correctionsMessage || '')}</blockquote><p><a href="${dashboardUrl}" style="display:inline-block;background:#d97706;color:white;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Corregir mi negocio</a></p></body></html>`
        : `<!doctype html><html lang="es"><body style="font-family:Arial,sans-serif;color:#333;line-height:1.6"><p>Hola ${escapeHtml(input.ownerName || 'usuario')},</p><p>Tu negocio <strong>${escapeHtml(input.businessName)}</strong> todavía está en borrador.</p><p>Cuando termines de completar la información, guarda los cambios y selecciona “Enviar a revisión” para que podamos publicarlo.</p><p><a href="${dashboardUrl}" style="display:inline-block;background:#2563eb;color:white;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Continuar editando mi negocio</a></p></body></html>`,
    });
    return { sent: true };
  } catch (error) {
    return { sent: false, failureReason: smtpFailure(error), diagnostic: smtpDiagnostic(error) };
  }
}
