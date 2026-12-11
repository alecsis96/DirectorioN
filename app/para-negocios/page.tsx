import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './page.module.css';

const STEPS = [
  {
    number: '01',
    title: 'Envía tu solicitud',
    description: 'Comparte los datos básicos de tu negocio. Puedes añadir fotos, dirección y horarios al completar la ficha.',
  },
  {
    number: '02',
    title: 'Revisamos la información',
    description: 'La solicitud pasa por una revisión antes de avanzar. Puedes consultar su estado en cualquier momento.',
  },
  {
    number: '03',
    title: 'Completa y publica tu ficha',
    description: 'Si se aprueba, completa el perfil. La ficha se publica después de su revisión final.',
  },
];

export const metadata: Metadata = {
  title: 'Registra tu negocio gratis en YajaGon | Yajalón',
  description: 'Solicita una ficha gratuita para tu negocio en el directorio local YajaGon de Yajalón.',
};

export default function ParaNegociosPage() {
  return (
    <main className={`directory-palette ${styles.page}`}>
      <section className={styles.hero} aria-labelledby="para-negocios-title">
        <div className={styles.heroInner}>
          <p className="dir-brand-text text-sm font-semibold">YajaGon para comercios de Yajalón</p>
          <h1 id="para-negocios-title" className={`${styles.title} dir-brand-text mt-3 text-3xl font-bold leading-tight sm:text-4xl`}>
            Registra tu negocio <span className={styles.titleAccent}>gratis en YajaGon</span>
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-700 sm:text-lg">
            Solicita una ficha pública para que las personas consulten la información de tu negocio y te contacten por WhatsApp si agregas ese medio. El directorio no promete clientes ni ventas.
          </p>

          <div className="mt-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <Link
              href="/registro-negocio?mode=new"
              className="dir-primary-action dir-focusable inline-flex min-h-12 w-full max-w-sm items-center justify-center gap-2 rounded-lg px-5 py-3 text-base font-semibold transition-colors sm:w-auto"
            >
              Registrar mi negocio gratis <span aria-hidden="true">→</span>
            </Link>
            <Link
              href="/mis-solicitudes"
              className="dir-brand-link dir-focusable inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-semibold underline-offset-4 hover:underline"
            >
              Consultar mi solicitud
            </Link>
          </div>

          <p className="mt-3 text-sm text-slate-600">Crear y mantener una ficha básica en el directorio es gratis. No necesitas tarjeta ni pagar mensualidad.</p>
        </div>
      </section>

      <section className={styles.process} aria-labelledby="process-heading">
        <div className="mx-auto max-w-5xl">
          <div className="max-w-xl">
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-600">Siguiente paso, con claridad</p>
            <h2 id="process-heading" className="dir-brand-text mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Así funciona la solicitud
            </h2>
          </div>

          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step.number} className={styles.step}>
                <span className={styles.stepNumber} aria-hidden="true">{step.number}</span>
                <h3 className="dir-brand-text mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={styles.faq} aria-labelledby="faq-heading">
        <div className="mx-auto max-w-5xl">
          <h2 id="faq-heading" className="dir-brand-text text-xl font-bold">Antes de empezar</h2>
          <dl className="mt-4 grid gap-5 sm:grid-cols-2">
            <div>
              <dt className="font-semibold text-slate-900">¿Necesito tener fotos, dirección y horarios listos?</dt>
              <dd className="mt-1 text-sm leading-6 text-slate-700">No. Puedes enviar la solicitud con datos básicos y completar esos detalles después de la revisión inicial.</dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}
