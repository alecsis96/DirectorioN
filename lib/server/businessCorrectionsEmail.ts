import nodemailer from 'nodemailer';

export type BusinessCorrectionsEmailResult = {
  sent: boolean;
  errorCode?: 'missing_email_configuration' | 'smtp_delivery_failed';
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
}[character] || character));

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
    return { sent: false, errorCode: 'missing_email_configuration' };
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
  } catch {
    return { sent: false, errorCode: 'smtp_delivery_failed' };
  }
}
