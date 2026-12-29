import Link from 'next/link';

export const metadata = {
  title: 'Ayuda | YajaGon',
  description: 'Encuentra ayuda para registrar gratis tu negocio, consultar tu solicitud y editar tu ficha en YajaGon.',
};

const faqs = [
  {
    question: '¿Cuánto cuesta tener una ficha en YajaGon?',
    answer: 'Registrar, publicar y mantener tu ficha en el directorio es gratis. No necesitas tarjeta ni pagar mensualidad.',
  },
  {
    question: '¿Cómo se publica mi negocio?',
    answer: 'Envía la solicitud con los datos básicos. Si la aprobamos, recibirás una invitación para acceder a tu borrador. Completa la ficha y envíala a revisión para que podamos publicarla.',
  },
  {
    question: '¿Cómo consulto mi solicitud?',
    answer: 'Conserva el folio que recibiste al enviarla. Si necesitas una actualización, escribe a soporte e incluye el folio y el nombre del negocio.',
  },
  {
    question: '¿Cómo actualizo mi ficha?',
    answer: 'Inicia sesión, abre Mis negocios y selecciona la ficha. En el editor puedes completar la información, los horarios y las fotos. Si tu ficha ya está publicada, usa la opción de edición disponible desde el panel.',
  },
  {
    question: '¿Pueden ayudarme con fotos o con la configuración?',
    answer: 'Sí. Puedes pedir una cotización para servicios opcionales de fotografía, redacción, diseño o configuración. La ficha gratuita sigue disponible si prefieres hacerlo por tu cuenta.',
  },
  {
    question: '¿Cómo funcionan las reseñas?',
    answer: 'Las personas con cuenta pueden dejar reseñas y calificaciones en las fichas. Las reseñas publicadas son visibles en el directorio.',
  },
];

const links = [
  { href: '/registro-negocio', title: 'Registrar mi negocio gratis', description: 'Envía los datos básicos de tu negocio.' },
  { href: '/alta-asistida', title: 'Servicios para comercios', description: 'Consulta cómo solicitar una cotización.' },
  { href: '/negocios', title: 'Explorar negocios', description: 'Busca comercios del directorio.' },
];

export default function AyudaPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-24 pt-10 text-slate-900 sm:px-6 sm:pt-14">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Ayuda de YajaGon</h1>
        <p className="mt-3 max-w-xl leading-relaxed text-slate-600">
          Resuelve dudas sobre tu solicitud, tu ficha o el directorio.
        </p>
        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2">
              <span className="block font-semibold">{link.title}</span>
              <span className="mt-1 block text-sm text-slate-600">{link.description}</span>
            </Link>
          ))}
        </div>
        <section aria-labelledby="help-faq" className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 id="help-faq" className="text-xl font-semibold">Preguntas frecuentes</h2>
          <dl className="mt-2 divide-y divide-slate-200">
            {faqs.map(({ question, answer }) => (
              <div key={question} className="py-4">
                <dt className="font-semibold">{question}</dt>
                <dd className="mt-1 leading-relaxed text-slate-600">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section aria-labelledby="help-contact" className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 id="help-contact" className="text-xl font-semibold">Contactar a soporte</h2>
          <p className="mt-2 text-slate-600">Si nos escribes por un negocio o una solicitud, incluye su nombre y el folio, si lo tienes.</p>
          <a href="mailto:al36xiz@gmail.com" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 font-semibold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2">
            Escribir por correo
          </a>
        </section>
      </div>
    </main>
  );
}
