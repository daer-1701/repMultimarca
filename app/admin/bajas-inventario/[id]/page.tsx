import { AdminPageShell } from "@/app/admin/_components/admin-page-shell";
import { BajaDetalleProductosTabla } from "@/app/admin/bajas-inventario/_components/baja-detalle-productos-tabla";
import { BajasInventarioNavTabs } from "@/app/admin/bajas-inventario/_components/bajas-inventario-nav-tabs";
import { getBajaDetalleAdmin } from "@/lib/data/bajas-inventario-listado";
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
  return { title: `Baja de inventario ${id}` };
}

export default async function AdminBajaDetallePage({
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

  const detalle = await getBajaDetalleAdmin(referenciaId);
  if (!detalle) notFound();

  const { header, lineas } = detalle;
  const queryExtra = new URLSearchParams();
  if (sp.desde?.trim()) queryExtra.set("desde", sp.desde.trim());
  if (sp.hasta?.trim()) queryExtra.set("hasta", sp.hasta.trim());
  if (sp.sucursal?.trim()) queryExtra.set("sucursal", sp.sucursal.trim());
  const volverHref = queryExtra.toString()
    ? `/admin/bajas-inventario/historial?${queryExtra.toString()}`
    : "/admin/bajas-inventario/historial";

  return (
    <AdminPageShell
      backHref={volverHref}
      backLabel="Volver al historial"
      title="Detalle de baja de inventario"
      description={`Sucursal: ${header.sucursalNombre}`}
    >
      <BajasInventarioNavTabs />

      <article className="overflow-hidden rounded-xl border border-white/10 bg-slate-950/40">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 bg-black/20 px-4 py-4 sm:px-5">
          <div className="min-w-0 space-y-1.5 text-sm">
            <p className="text-xs text-slate-500">
              {header.fecha.toLocaleString("es-BO", formatoMostrarFechaHoraBo)}
            </p>
            <p className="text-slate-300">
              <span className="text-slate-500">Sucursal de salida:</span>{" "}
              <strong className="font-medium text-white">{header.sucursalNombre}</strong>
            </p>
            <p className="text-slate-300">
              <span className="text-slate-500">Registrado por:</span> {header.usuarioNombre}
            </p>
            <div>
              <span className="text-slate-500 text-xs uppercase tracking-wide font-medium">Motivo / Nota:</span>
              {header.tieneMotivo && header.motivo ? (
                <div className="mt-1 inline-block rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-1.5 text-sm font-medium text-rose-200">
                  {header.motivo}
                </div>
              ) : (
                <p className="text-sm italic text-slate-500">Sin motivo especificado</p>
              )}
            </div>
          </div>
          <div className="text-right text-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Productos dados de baja</p>
            <p className="mt-1 font-mono text-lg tabular-nums text-rose-100">
              {header.cantidadLineas} línea{header.cantidadLineas === 1 ? "" : "s"}
            </p>
            <p className="text-xs text-slate-500">{header.cantidadUnidades} unidades en total</p>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Productos descontados del stock (FIFO)
          </h2>
          <BajaDetalleProductosTabla lineas={lineas} />
        </div>
      </article>

      <p className="mt-4">
        <Link href={volverHref} className="text-sm text-rose-300 hover:text-rose-200">
          ← Volver al historial
        </Link>
      </p>
    </AdminPageShell>
  );
}
