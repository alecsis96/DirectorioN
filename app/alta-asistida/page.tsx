import Link from 'next/link';

export const metadata = {
  title: 'Servicios para comercios | YajaGon',
  description: 'Solicita una cotización para servicios opcionales de fotografía, diseño, redacción o configuración. Tu ficha en YajaGon es gratis.',
};

const services = [
  { title: 'Fotografía', description: 'Fotos de tu local, productos o espacio de atención.' },
  { title: 'Redacción y diseño', description: 'Ayuda para describir lo que ofreces y preparar imágenes para tu ficha.' },
  { title: 'Configuración de tu ficha', description: 'Apoyo para organizar los datos, horarios, fotos y medios de contacto.' },
];

export default function AltaAsistidaPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-24 pt-10 text-slate-900 sm:px-6 sm:pt-14">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Servicios para comercios</h1>
        <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">
          Crear, publicar y mantener tu ficha en YajaGon es gratis. Si quieres ayuda para prepararla,
          puedes solicitar una cotización por el servicio que necesites.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="mailto:al36xiz@gmail.com?subject=Cotizaci%C3%B3n%20de%20servicios%20para%20mi%20negocio"
            className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 font-semibold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Solicitar cotización
          </a>
          <Link href="/registro-negocio" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 font-semibold hover:border-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2">
            Registrar mi negocio gratis
          </Link>
        </div>
        <section aria-labelledby="services-heading" className="mt-10">
          <h2 id="services-heading" className="text-xl font-semibold">En qué podemos ayudarte</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {services.map(({ title, description }) => (
              <div key={title} className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
              </div>
            ))}
          </div>
        </section>
        <section aria-labelledby="quote-heading" className="mt-7 rounded-xl border border-slate-200 bg-white p-5">
          <h2 id="quote-heading" className="font-semibold">Qué incluir en la solicitud de cotización</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Cuéntanos cómo se llama tu negocio y en qué necesitas ayuda. El alcance y el precio se acuerdan antes de contratar.
            Todas las fichas siguen el mismo proceso de revisión y publicación.
          </p>
        </section>
      </div>
    </main>
  );
}
