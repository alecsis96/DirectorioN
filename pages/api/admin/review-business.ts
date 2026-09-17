import type { NextApiRequest, NextApiResponse } from 'next';
import { getAdminAuth, getAdminFirestore } from '../../../lib/server/firebaseAdmin';
import { hasAdminOverride } from '../../../lib/adminOverrides';
import { rateLimit } from '../../../lib/rateLimit';
import { csrfProtection } from '../../../lib/csrfProtection';
import {
  assertSupportedApplicationVersion,
  getApplicationBusinessData,
  isApplicationV2,
  resolveApplicationOwnerId,
} from '../../../lib/applications/compatibility';
import { approveAndDeliverApplicationV2 } from '../../../lib/server/applicationV2ApprovalWorkflow';
import {
  deliverBusinessCorrectionsEmail,
  reviewExistingBusiness,
} from '../../../lib/server/businessReviewWorkflow';
import { resolveBusinessOwnerNotificationRecipient } from '../../../lib/server/businessOwnerNotificationRecipient';

const limiter = rateLimit({ interval: 60000, uniqueTokenPerInterval: 20 });

type ReviewBody = {
  businessId?: string;
  action?: 'approve' | 'request_changes' | 'reject';
  notes?: string;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // CSRF Protection
  if (!csrfProtection(req, res)) return;

  // Rate limiting: 20 requests per minute
  if (!limiter.check(req, res, 20)) return;

  try {
    // Verificar autenticación admin
    const authHeader = req.headers.authorization ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    
    if (!token) {
      return res.status(401).json({ error: 'Missing token' });
    }

    const auth = getAdminAuth();
    const decoded = await auth.verifyIdToken(token, true);
    
    if (!(decoded as any).admin && !hasAdminOverride(decoded.email)) {
      return res.status(403).json({ error: 'Forbidden - Admin access required' });
    }

    const { businessId, action, notes }: ReviewBody = req.body ?? {};
    
    if (!businessId || typeof businessId !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid businessId' });
    }
    
    if (!action || !['approve', 'request_changes', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Invalid action' });
    }
    
    // Validar longitud del notes para prevenir ataques
    if (notes !== undefined && (typeof notes !== 'string' || notes.length > 1000)) {
      return res.status(400).json({ error: 'Notes field too long (max 1000 chars)' });
    }
    if ((action === 'request_changes' || action === 'reject') &&
      (typeof notes !== 'string' || !notes.trim())) {
      return res.status(400).json({ error: 'El mensaje de correcciones es obligatorio' });
    }

    const db = getAdminFirestore();
    
    // Primero buscar en businesses (segunda revisión)
    const businessRef = db.doc(`businesses/${businessId}`);
    const businessSnap = await businessRef.get();
    
    if (businessSnap.exists) {
      let reviewResult;
      try {
        reviewResult = await reviewExistingBusiness({
          db,
          businessId,
          adminUid: decoded.uid,
          // Alias temporal para clientes anteriores a R5E-B. En businesses,
          // `reject` nunca rechaza la application: solicita correcciones.
          action: action === 'approve' ? 'approve' : 'request_changes',
          notes,
        });
      } catch (error) {
        if (error instanceof Error && error.message === 'El negocio ya no está en revisión') {
          return res.status(409).json({ error: error.message });
        }
        throw error;
      }

      const businessData = reviewResult.business;
      if (action === 'approve') {
        
        // Enviar notificaciones (email y WhatsApp)
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
        const ownerEmail = businessData?.ownerEmail;
        const ownerPhone = businessData?.phone || businessData?.WhatsApp;
        const businessName = businessData?.name;
        const ownerName = businessData?.ownerName;
        
        // Enviar email
        if (ownerEmail) {
          try {
            await fetch(`${baseUrl}/api/send-email-notification`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                type: 'approved',
                to: ownerEmail,
                businessName,
                ownerName,
              }),
            });
            console.log(`📧 Email notification sent to ${ownerEmail}`);
          } catch (emailError) {
            console.warn('Failed to send email notification:', emailError);
          }
        }
        
        // Enviar WhatsApp
        if (ownerPhone) {
          try {
            // Normalizar número de teléfono (agregar +52 si no tiene código)
            let phoneNumber = ownerPhone.replace(/\D/g, '');
            if (!phoneNumber.startsWith('52') && phoneNumber.length === 10) {
              phoneNumber = '52' + phoneNumber;
            }
            if (!phoneNumber.startsWith('+')) {
              phoneNumber = '+' + phoneNumber;
            }
            
            await fetch(`${baseUrl}/api/send-whatsapp-notification`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                type: 'approved',
                to: phoneNumber,
                businessName,
                ownerName,
              }),
            });
            console.log(`📱 WhatsApp notification sent to ${phoneNumber}`);
          } catch (whatsappError) {
            console.warn('Failed to send WhatsApp notification:', whatsappError);
          }
        }
        
        return res.status(200).json({ ok: true, message: 'Business published successfully', businessId });
      } else {
        let emailDelivery: Awaited<ReturnType<typeof deliverBusinessCorrectionsEmail>> | undefined;
        if (reviewResult.correctionNotification) {
          const recipient = await resolveBusinessOwnerNotificationRecipient({
            db,
            auth,
            businessId,
            business: businessData,
          });
          emailDelivery = await deliverBusinessCorrectionsEmail({
            reference: reviewResult.correctionNotification.reference,
            businessId,
            businessName: businessData?.name || businessData?.businessName || 'Sin nombre',
            ownerEmail: recipient.email,
            ownerName: businessData?.ownerName,
            message: reviewResult.correctionNotification.message,
          });
        }
        return res.status(200).json({
          ok: true,
          message: 'Corrections requested; business returned to draft',
          email: {
            status: emailDelivery?.sent ? 'sent' : emailDelivery?.skipped ? 'skipped' : 'failed',
            ...(emailDelivery?.skipped && emailDelivery.skipReason === 'missing_owner_email'
              ? { skipReason: 'missing_owner_email' }
              : {}),
          },
        });
      }
    }
    
    // Si no existe en businesses, buscar en applications (primera revisión)
    const appRef = db.doc(`applications/${businessId}`);
    const appSnap = await appRef.get();
    
    if (!appSnap.exists) {
      return res.status(404).json({ error: 'Application or business not found' });
    }

    const appData = appSnap.data() || {};
    assertSupportedApplicationVersion(appData);
    const applicationV2 = isApplicationV2(appData);
    const applicationBusiness = getApplicationBusinessData(appData);

    if (action === 'request_changes') {
      return res.status(409).json({
        error: 'Las correcciones posteriores pertenecen a un business existente.',
      });
    }

    if (applicationV2) {
      if (action !== 'approve') {
        return res.status(409).json({
          error: 'La revisión v2 sólo permite aprobación segura en esta fase.',
        });
      }
      const result = await approveAndDeliverApplicationV2(businessId, decoded.uid);
      return res.status(200).json({
        ...result,
        message: result.created ? 'Ownerless business approved' : 'Application already approved',
      });
    }
    
    console.log('🔍 [review-business] Application data:', {
      businessId,
      ownerId: appData?.ownerId,
      ownerUid: appData?.ownerUid,
      ownerEmail: appData?.ownerEmail,
      businessName: applicationBusiness.businessName,
      schemaVersion: appData.schemaVersion,
    });

    if (action === 'approve') {
      // Crear el negocio en businesses
      const businessRef = db.collection('businesses').doc();
      const now = new Date();
      
      // En v1 se conserva applications/{uid}; v2 ya salió por el servicio seguro anterior.
      const finalOwnerId = resolveApplicationOwnerId(businessId, appData);
      
      console.log('📝 [review-business] Creating business with ownerId:', finalOwnerId);

      const newBusiness: Record<string, unknown> = {
        name: applicationBusiness.businessName || 'Sin nombre',
        category: applicationBusiness.category || '',
        description: applicationBusiness.description || '',
        address: applicationBusiness.address || '',
        colonia: applicationBusiness.colonia || '',
        phone: applicationBusiness.phone || appData.ownerPhone || '',
        WhatsApp: applicationBusiness.whatsapp || '',
        Facebook: applicationBusiness.facebookPage || '',
        hours: applicationBusiness.hours || '',
        horarios: applicationBusiness.horarios || {},
        ownerEmail: appData.ownerEmail || '',
        ownerName: appData.ownerName || '',
        plan: 'free', // Siempre inicia como free
        featured: false,
        isOpen: 'si',
        rating: 0,
        logoUrl: applicationBusiness.logoUrl || null,
        coverUrl: applicationBusiness.coverPhoto || null,
        image1: Array.isArray(applicationBusiness.gallery) ? applicationBusiness.gallery[0] || null : null,
        image2: Array.isArray(applicationBusiness.gallery) ? applicationBusiness.gallery[1] || null : null,
        image3: Array.isArray(applicationBusiness.gallery) ? applicationBusiness.gallery[2] || null : null,
        images: applicationBusiness.gallery || [],
        location: applicationBusiness.location || null,
        hasEnvio: applicationBusiness.hasEnvio || false,
        status: 'draft', // Cambiado a 'draft' - necesita edición del dueño antes de publicar
        approvedAt: now,
        approvedBy: decoded.uid,
        createdAt: appData?.createdAt || now,
        updatedAt: now,
      };
      if (finalOwnerId) newBusiness.ownerId = finalOwnerId;
      await businessRef.set(newBusiness);
      // Compatibilidad v1: la ruta histórica consumía applications/{uid}.
      await appRef.delete();

      console.log(`✅ [review-business] Business ${businessRef.id} created successfully`);
      console.log(`   - ownerId: ${finalOwnerId}`);
      console.log(`   - ownerEmail: ${appData?.ownerEmail}`);
      console.log(`   - businessName: ${appData?.businessName}`);

      // Enviar notificaciones (email y WhatsApp)
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
      const ownerEmail = appData?.ownerEmail;
      const ownerPhone = applicationBusiness.phone || applicationBusiness.whatsapp || appData.ownerPhone;
      const businessName = applicationBusiness.businessName;
      const ownerName = appData?.ownerName;
      
      // Enviar email
      if (ownerEmail) {
        try {
          await fetch(`${baseUrl}/api/send-email-notification`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              type: 'approved',
              to: ownerEmail,
              businessName,
              ownerName,
              applicationId: businessId,
              businessId: businessRef.id,
            }),
          });
          console.log(`📧 Email notification sent to ${ownerEmail}`);
        } catch (emailError) {
          console.warn('Failed to send email notification:', emailError);
        }
      }
      
      // Enviar WhatsApp
      if (ownerPhone) {
        try {
          // Normalizar número de teléfono (agregar +52 si no tiene código)
          let phoneNumber = ownerPhone.replace(/\D/g, '');
          if (!phoneNumber.startsWith('52') && phoneNumber.length === 10) {
            phoneNumber = '52' + phoneNumber;
          }
          if (!phoneNumber.startsWith('+')) {
            phoneNumber = '+' + phoneNumber;
          }
          
          await fetch(`${baseUrl}/api/send-whatsapp-notification`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              type: 'approved',
              to: phoneNumber,
              businessName,
              ownerName,
              applicationId: businessId,
              businessId: businessRef.id,
            }),
          });
          console.log(`📱 WhatsApp notification sent to ${phoneNumber}`);
        } catch (whatsappError) {
          console.warn('Failed to send WhatsApp notification:', whatsappError);
        }
      }

      return res.status(200).json({ ok: true, message: 'Business approved and created successfully', businessId: businessRef.id });
    } else {
      // Rechazar: actualizar en applications
      await appRef.update({
        status: 'rejected',
        rejectedAt: new Date(),
        rejectedBy: decoded.uid,
        rejectionNotes: notes || 'Sin motivo especificado',
        updatedAt: new Date(),
      });

      // Enviar email de rechazo
      try {
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
        await fetch(`${baseUrl}/api/send-email-notification`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            type: 'rejected',
            to: appData?.ownerEmail,
            businessName: applicationBusiness.businessName,
            ownerName: appData?.ownerName,
            applicationId: businessId,
            businessId: typeof appData.businessId === 'string' ? appData.businessId : null,
            rejectionNotes: notes || 'Por favor revisa la información de tu negocio y asegúrate de que esté completa y precisa.',
          }),
        });
      } catch (emailError) {
        console.warn('Failed to send rejection email:', emailError);
      }

      return res.status(200).json({ ok: true, message: 'Application rejected successfully' });
    }
  } catch (error) {
    console.error('[admin/review-business] error', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
