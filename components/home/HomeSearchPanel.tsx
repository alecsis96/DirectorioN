import Link from "next/link";
import { Search } from "lucide-react";
import type { ComponentType, SVGProps } from "react";

type Props = {
  categories: Array<{ id: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement>>; href: string }>;
};

export default function HomeSearchPanel({ categories }: Props) {
  return (
    <div id="buscar-negocios" className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:mt-6 sm:p-4">
      <form action="/negocios" method="get" className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="home-search" className="sr-only">Buscar negocios</label>
        <div className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-lg border border-slate-300 bg-white px-4 focus-within:border-[#17324D] focus-within:ring-2 focus-within:ring-[#17324D]/20">
          <Search className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
          <input
            id="home-search"
            name="q"
            type="search"
            placeholder="Ej. pollerías, tacos, café o farmacias"
            className="min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-500"
          />
        </div>
        <button
          type="submit"
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#9A3412] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#7C2D12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102A43]"
        >
          Buscar <Search className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>

      <nav aria-label="Accesos rápidos" className="mt-3 grid grid-cols-2 gap-2">
        {[
          ["Abierto ahora", "/negocios?quickFilter=open"],
          ["Con entrega", "/negocios?quickFilter=delivery"],
        ].map(([label, href]) => <Link key={label} href={href} className="flex min-h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-center text-xs font-semibold text-[#17324D]">{label}</Link>)}
      </nav>
      <nav aria-label="Categorías" className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-6">
        {categories.map((item) => <Link key={item.id} href={item.href} className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white p-2 text-sm font-medium text-[#17324D] hover:border-[#17324D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17324D]"><item.icon aria-hidden="true" className="h-6 w-6" />{item.label}</Link>)}
        <Link href="/negocios" className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white p-2 text-sm font-medium text-[#17324D]"> <span aria-hidden="true" className="text-2xl">＋</span>Ver todas</Link>
      </nav>
    </div>
  );
}
