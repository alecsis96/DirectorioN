export type ApplicationStatusRecord = {
  type: 'application' | 'business';
  status?: string;
  businessStatus?: string;
  applicationStatus?: string;
  informationRequest?: { message?: string; status?: string } | null;
  rejectionReason?: string;
  adminNotes?: string;
};

export type ApplicationStatusPresentation = {
  label: string;
  description: string;
  nextStep?: string;
  tone: 'info' | 'warning' | 'success' | 'error' | 'neutral';
  terminal?: boolean;
};

export function presentApplicationStatus(item: ApplicationStatusRecord): ApplicationStatusPresentation {
  if (item.type === 'business') {
    const businessStatus = item.businessStatus || item.status || 'draft';
    const applicationStatus = item.applicationStatus || 'submitted';

    if (businessStatus === 'published' || item.status === 'published') {
      return { label: 'Publicado', description: 'Tu negocio ya está visible en el directorio.', tone: 'success' };
    }
    if (businessStatus === 'deleted') {
      return { label: 'Cerrado', description: 'Este registro ya no está activo.', tone: 'neutral', terminal: true };
    }
    if (applicationStatus === 'rejected' || businessStatus === 'rejected') {
      return {
        label: 'Requiere cambios',
        description: item.rejectionReason || item.adminNotes || 'Revisa las indicaciones para continuar.',
        nextStep: 'Revisar mi ficha',
        tone: 'error',
      };
    }
    if (applicationStatus === 'needs_info') {
      const message = item.informationRequest?.status === 'pending'
        ? item.informationRequest.message
        : undefined;
      return {
        label: 'Falta información',
        description: message || item.adminNotes || 'Completa la información indicada en tu ficha.',
        nextStep: 'Completar mi ficha',
        tone: 'warning',
      };
    }
    if (applicationStatus === 'approved' && businessStatus === 'draft') {
      return {
        label: 'Aprobada para completar ficha',
        description: 'La solicitud fue aprobada. Completa tu ficha; aún no está publicada.',
        nextStep: 'Completar mi ficha',
        tone: 'info',
      };
    }
    if (businessStatus === 'in_review') {
      return {
        label: 'En revisión',
        description: 'Tu ficha está en revisión y todavía no es pública.',
        tone: 'info',
      };
    }
    if (applicationStatus === 'ready_for_review') {
      return {
        label: 'Lista para revisión',
        description: 'Tu ficha está completa, pero aún no se ha enviado a revisión ni está publicada.',
        nextStep: 'Enviar ficha a revisión',
        tone: 'info',
      };
    }
    return {
      label: 'Solicitud recibida',
      description: 'Completa tu ficha para continuar con el proceso de publicación.',
      nextStep: 'Completar mi ficha',
      tone: 'neutral',
    };
  }

  switch (item.status) {
    case 'pending':
    case 'submitted':
      return { label: 'En revisión', description: 'Tu solicitud inicial está siendo revisada.', tone: 'info' };
    case 'needs_info':
      return {
        label: 'Falta información',
        description: item.informationRequest?.status === 'pending' && item.informationRequest.message
          ? item.informationRequest.message
          : 'Revisa las indicaciones para continuar.',
        tone: 'warning',
      };
    case 'approved':
      return {
        label: 'Solicitud aprobada',
        description: 'La aprobación de la solicitud no confirma por sí sola que la ficha esté publicada.',
        tone: 'success',
      };
    case 'rejected':
      return {
        label: 'Solicitud rechazada',
        description: item.rejectionReason || 'Esta solicitud fue cerrada. Puedes iniciar un nuevo registro.',
        nextStep: 'Iniciar un nuevo registro',
        tone: 'error',
        terminal: true,
      };
    case 'deleted':
      return { label: 'Solicitud cerrada', description: 'Este registro ya no está activo.', tone: 'neutral', terminal: true };
    default:
      return { label: 'Estado por confirmar', description: 'Consulta con el equipo de YajaGon para conocer el siguiente paso.', tone: 'neutral' };
  }
}
