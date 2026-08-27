import { AdminPageShell } from "@/app/admin/_components/admin-page-shell";
import { TraspasoDetalleProductosTabla } from "@/app/admin/traspasos/_components/traspaso-detalle-productos-tabla";
import { TraspasosNavTabs } from "@/app/admin/traspasos/_components/traspasos-nav-tabs";
import { getTraspasoDetalleAdmin } from "@/lib/data/traspasos-listado";
import { formatoMostrarFechaHoraBo } from "@/lib/fecha-bolivia";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return { title: `Traspaso ${id}` };
}

export default async function AdminTraspasoDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ desde?: string; hasta?: string; sucursal?: string }>;
}) {
  const { id: idParam } = await params;
  const sp = await searchParams;
  const referenciaId = Number(idParam);
  if (!Number.isFinite(referenciaId) || referenciaId < 1) notFound();

  const detalle = await getTraspasoDetalleAdmin(referenciaId);
  if (!detalle) notFound();

  const { header, lineas } = detalle;
  const queryExtra = new URLSearchParams();
  if (sp.desde?.trim()) queryExtra.set("desde", sp.desde.trim());
  if (sp.hasta?.trim()) queryExtra.set("hasta", sp.hasta.trim());
  if (sp.sucursal?.trim()) queryExtra.set("sucursal", sp.sucursal.trim());
  const volverHref = queryExtra.toString()
    ? `/admin/traspasos/historial?${queryExtra.toString()}`
    : "/admin/traspasos/historial";

  return (
    <AdminPageShell
      backHref={volverHref}
      backLabel="Volver al historial"
      title="Detalle de traspaso"
      description={`${header.origenNombre} → ${header.destinoNombre}`}
    >
      <TraspasosNavTabs />

      <article className="overflow-hidden rounded-xl border border-white/10 bg-slate-950/40">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 bg-black/20 px-4 py-4 sm:px-5">
          <div className="min-w-0 space-y-1.5 text-sm">
            <p className="text-xs text-slate-500">
              {header.fecha.toLocaleString("es-BO", formatoMostrarFechaHoraBo)}
            </p>
            <p className="text-slate-300">
              <span className="text-slate-500">Origen:</span> {header.origenNombre}
            </p>
            <p className="text-slate-300">
              <span className="text-slate-500">Destino:</span> {header.destinoNombre}
            </p>
            <p className="text-slate-300">
              <span className="text-slate-500">Registrado por:</span> {header.usuarioNombre}
            </p>
            {header.nota ? (
              <p className="text-slate-400">
                <span className="text-slate-500">Nota:</span> {header.nota}
              </p>
            ) : null}
          </div>
          <div className="text-right text-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Productos</p>
            <p className="mt-1 font-mono text-lg tabular-nums text-sky-100">
              {header.cantidadLineas} línea{header.cantidadLineas === 1 ? "" : "s"}
            </p>
            <p className="text-xs text-slate-500">{header.cantidadUnidades} unidades</p>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Productos trasladados
          </h2>
          <TraspasoDetalleProductosTabla lineas={lineas} />
        </div>
      </article>

      <p className="mt-4">
        <Link href={volverHref} className="text-sm text-sky-300 hover:text-sky-200">
          ← Volver al historial
        </Link>
      </p>
    </AdminPageShell>
  );
}
