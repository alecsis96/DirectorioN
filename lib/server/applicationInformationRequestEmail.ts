import nodemailer from 'nodemailer';

export type ApplicationInformationEmailResult = {
  sent: boolean;
  failureReason?: 'missing_email_configuration' | 'smtp_delivery_failed';
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
}[character] || character));

/** Server-only notification for an application before it becomes a business. */
export async function sendApplicationInformationRequestEmail(input: {
  to: string;
  applicantName?: string;
  businessName: string;
  message: string;
}): Promise<ApplicationInformationEmailResult> {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  if (!user || !pass) return { sent: false, failureReason: 'missing_email_configuration' };

  try {
    const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
    await transporter.sendMail({
      from: `"YajaGon" <${user}>`,
      to: input.to,
      subject: 'Necesitamos un dato más sobre tu solicitud en YajaGon',
      html: `<!doctype html><html lang="es"><body style="font-family:Arial,sans-serif;color:#333;line-height:1.6"><p>Hola ${escapeHtml(input.applicantName || '') || 'hola'},</p><p>Estamos revisando tu solicitud para <strong>${escapeHtml(input.businessName)}</strong>.</p><p>Necesitamos la siguiente información:</p><blockquote style="margin:16px 0;padding:12px 16px;border-left:4px solid #2563eb;background:#eff6ff">${escapeHtml(input.message)}</blockquote><p>Responde a este correo con la información para que podamos continuar con tu solicitud.</p></body></html>`,
    });
    return { sent: true };
  } catch {
    return { sent: false, failureReason: 'smtp_delivery_failed' };
  }
}
