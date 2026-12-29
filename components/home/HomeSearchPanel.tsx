import Link from "next/link";
import { Clock3, Grid2X2, Search, Truck } from "lucide-react";
import type { ComponentType, SVGProps } from "react";

type Props = {
  categories: Array<{ id: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement>>; href: string }>;
};

export default function HomeSearchPanel({ categories }: Props) {
  return (
    <div id="buscar-negocios" className="mt-5 sm:mt-6">
      <form action="/negocios" method="get" className="flex gap-2">
        <label htmlFor="home-search" className="sr-only">Buscar negocios</label>
        <div className="dir-search-control flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3">
          <Search className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
          <input
            id="home-search"
            name="q"
            type="search"
            placeholder="Busca un negocio"
            className="min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-500"
          />
        </div>
        <button
          type="submit"
          className="dir-primary-action dir-focusable inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition sm:px-6"
        >
          Buscar
        </button>
      </form>

      <nav aria-label="Accesos rápidos" className="mt-3 flex flex-wrap gap-2">
        <Link href="/negocios?quickFilter=open" className="dir-focusable dir-open-chip inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold sm:text-sm">
          <Clock3 aria-hidden="true" size={16} /> Abierto ahora
        </Link>
        <Link href="/negocios?quickFilter=delivery" className="dir-focusable dir-secondary-control inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold sm:text-sm">
          <Truck aria-hidden="true" size={16} /> Con entrega
        </Link>
      </nav>
      <h2 id="home-categories" className="dir-brand-text mt-7 text-xl font-bold tracking-tight">Explora por categoría</h2>
      <nav aria-labelledby="home-categories" className="mt-3 grid grid-cols-3 gap-2">
        {categories.map((item) => (
          <Link key={item.id} href={item.href} className="dir-focusable dir-secondary-control flex min-h-[4.25rem] flex-col items-center justify-center gap-1.5 rounded-xl border p-2 text-center text-sm font-semibold">
            <item.icon aria-hidden="true" className="h-5 w-5 text-[#0f6b60]" />{item.label}
          </Link>
        ))}
        <Link href="/negocios" className="dir-focusable dir-secondary-control flex min-h-[4.25rem] flex-col items-center justify-center gap-1.5 rounded-xl border p-2 text-center text-sm font-semibold">
          <Grid2X2 aria-hidden="true" className="h-5 w-5 text-[#0f6b60]" />Ver todas
        </Link>
      </nav>
    </div>
  );
}
