import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Camera, FilePenLine, Store } from 'lucide-react';

export const metadata = {
  title: 'Servicios para comercios | YajaGon',
  description: 'Solicita una cotización para fotografía, diseño, redacción o configuración. Tu ficha en YajaGon es gratis.',
};

const services = [
  { icon: Camera, title: 'Fotos de tu negocio', description: 'Tu fachada para que te encuentren y fotos de lo que vendes para que sepan qué encontrarán al llegar.', color: 'bg-[#fbe5d5] text-[#8a351c]' },
  { icon: FilePenLine, title: 'Redacción y diseño', description: 'Una descripción clara de lo que ofreces y fotos de portada o piezas visuales que reflejen tu negocio.', color: 'bg-[#e1eed7] text-[#315b2e]' },
  { icon: Store, title: 'Configuración de tu ficha', description: 'Te ayudamos a organizar horarios, ubicación, medios de contacto e imágenes en un solo lugar.', color: 'bg-[#e1ebf4] text-[#234965]' },
];

const quoteHref = 'mailto:al36xiz@gmail.com?subject=Cotizaci%C3%B3n%20de%20servicios%20para%20mi%20negocio';

export default function AltaAsistidaPage() {
  return (
    <main className="min-h-screen bg-[#f8f5ee] px-4 pb-24 pt-5 text-[#142b3e] sm:px-8 sm:pt-10">
      <div className="mx-auto max-w-6xl">
        <section className="grid overflow-hidden rounded-[2rem] bg-[#162f40] text-white md:grid-cols-[1.05fr_0.95fr]">
          <div className="flex flex-col justify-center px-6 py-9 sm:p-12 lg:p-16">
            <p className="mb-4 text-sm font-semibold text-[#cbe3ae]">Servicios para comercios de Yajalón</p>
            <h1 className="max-w-xl text-4xl font-bold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
              Dale a tu negocio una ficha que se sienta tuya
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-200 sm:text-lg">
              Tu ficha en YajaGon es gratis, desde el registro hasta su publicación y mantenimiento.
              Si quieres ayuda con las fotos, el texto o la configuración, puedes pedir una cotización.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <a href={quoteHref} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#f7c18a] px-5 font-bold text-[#352318] hover:bg-[#ffcf9e] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                Solicitar cotización <ArrowUpRight aria-hidden="true" size={17} />
              </a>
              <Link href="/registro-negocio" className="inline-flex min-h-11 items-center font-semibold text-white underline decoration-[#cbe3ae] decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">
                Registrar mi negocio gratis
              </Link>
            </div>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden bg-[#374f3c] md:aspect-auto">
            <Image src="/images/servicios-comercio-yajalon.webp" alt="Escena ilustrativa de una panadería de barrio" fill sizes="(max-width: 767px) 100vw, 50vw" className="object-cover" />
          </div>
        </section>

        <section aria-labelledby="services-heading" className="mt-9 sm:mt-12">
          <h2 id="services-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">En qué podemos ayudarte</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {services.map(({ icon: Icon, title, description, color }) => (
              <div key={title} className="rounded-2xl border border-[#ded8cc] bg-[#fffdf9] p-5 sm:p-6">
                <span className={`mb-4 inline-flex rounded-xl p-3 ${color}`}><Icon aria-hidden="true" size={22} /></span>
                <h3 className="text-lg font-bold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">{description}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="quote-heading" className="mt-6 flex flex-col gap-2 border-l-4 border-[#b36a4c] bg-[#f4e8dd] px-5 py-4 sm:px-6">
          <h2 id="quote-heading" className="font-bold">Cómo pedir una cotización</h2>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
            Envíanos el nombre de tu negocio y cuéntanos qué necesitas. Acordamos contigo el alcance
            y el precio antes de empezar. Todas las fichas pasan por la misma revisión.
          </p>
        </section>
      </div>
    </main>
  );
}
