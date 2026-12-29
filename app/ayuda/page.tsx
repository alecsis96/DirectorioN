import Link from 'next/link';
import { ArrowRight, ChevronDown, FilePlus2, Mail, Store } from 'lucide-react';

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

const actions = [
  { href: '/registro-negocio', icon: FilePlus2, label: 'Registrar mi negocio gratis', detail: 'Envía los datos básicos para solicitar tu ficha.' },
  { href: '/mis-negocios', icon: Store, label: 'Gestionar mi ficha', detail: 'Consulta tus negocios y actualiza sus datos.' },
  { href: '#contacto', icon: Mail, label: 'Consultar una solicitud', detail: 'Escríbenos con el folio que recibiste.' },
];

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8a351c]';

export default function AyudaPage() {
  return (
    <main className="min-h-screen bg-[#f8f5ee] px-4 pb-24 pt-5 text-[#142b3e] sm:px-8 sm:pt-10">
      <div className="mx-auto max-w-6xl">
        <header className="rounded-[2rem] bg-[#162f40] px-6 py-8 text-white sm:px-12 sm:py-12">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Ayuda de YajaGon</h1>
          <p className="mt-3 max-w-xl leading-relaxed text-slate-200">
            Registra tu negocio gratis, consulta tu solicitud o encuentra cómo editar tu ficha.
          </p>
        </header>

        <div className="mt-6 grid items-start gap-7 lg:grid-cols-[0.8fr_1.2fr] lg:gap-9">
          <div className="space-y-5">
            <nav aria-labelledby="help-actions" className="overflow-hidden rounded-2xl border border-[#ded8cc] bg-[#fffdf9]">
              <h2 id="help-actions" className="border-b border-[#e9e1d5] px-5 py-4 text-lg font-bold">¿Qué necesitas hacer?</h2>
              <ul className="divide-y divide-[#e9e1d5] px-2">
                {actions.map(({ href, icon: Icon, label, detail }) => (
                  <li key={href}>
                    <Link href={href} className={`group my-1 flex min-h-16 items-center gap-3 rounded-lg px-3 py-3 hover:bg-[#f4e8dd] ${focus}`}>
                      <span className="shrink-0 rounded-lg bg-[#e1eed7] p-2.5 text-[#315b2e]"><Icon size={19} aria-hidden="true" /></span>
                      <span>
                        <span className="block font-semibold">{label}</span>
                        <span className="mt-0.5 block text-sm text-slate-700">{detail}</span>
                      </span>
                      <ArrowRight className="ml-auto shrink-0 text-[#8a351c]" size={17} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <section id="contacto" aria-labelledby="help-contact" className="scroll-mt-24 rounded-2xl border border-[#e6d4c3] bg-[#f4e8dd] p-5">
              <h2 id="help-contact" className="text-lg font-bold">Contactar a soporte</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                Si nos escribes por una ficha o solicitud, incluye el nombre del negocio y el folio, si lo tienes.
              </p>
              <a href="mailto:al36xiz@gmail.com" className={`mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#162f40] px-4 font-semibold text-white hover:bg-[#214458] ${focus}`}>
                <Mail size={17} aria-hidden="true" /> Escribir por correo
              </a>
            </section>
          </div>

          <section aria-labelledby="help-faq" className="rounded-2xl border border-[#ded8cc] bg-[#fffdf9] px-5 pt-5 sm:px-7 sm:pt-6">
            <h2 id="help-faq" className="text-2xl font-bold tracking-tight">Preguntas frecuentes</h2>
            <div className="mt-3 divide-y divide-[#e9e1d5]">
              {faqs.map(({ question, answer }) => (
                <details key={question} className="group">
                  <summary className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-3 font-semibold [&::-webkit-details-marker]:hidden ${focus}`}>
                    {question}
                    <ChevronDown size={19} aria-hidden="true" className="shrink-0 text-[#8a351c] group-open:rotate-180" />
                  </summary>
                  <p className="pb-4 pr-4 leading-relaxed text-slate-700">{answer}</p>
                </details>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-[#e9e1d5] py-3">
              <Link className={`inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 ${focus}`} href="/alta-asistida">Servicios para comercios</Link>
              <Link className={`inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 ${focus}`} href="/negocios">Explorar negocios</Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
