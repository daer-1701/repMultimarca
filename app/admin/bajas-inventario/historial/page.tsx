import { AdminPageShell } from "@/app/admin/_components/admin-page-shell";
import { BajasInventarioNavTabs } from "@/app/admin/bajas-inventario/_components/bajas-inventario-nav-tabs";
import { listBajasAdmin, sumTotalesBajasAdminEnRango } from "@/lib/data/bajas-inventario-listado";
import { listSucursales } from "@/lib/data/sucursales";
import { resolveAdminListadoFiltro } from "@/lib/filtros/search-params";
import { formatoMostrarFechaHoraBo } from "@/lib/fecha-bolivia";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Historial de bajas de inventario",
};

export default async function AdminBajasInventarioHistorialPage({
  searchParams,
}: {
  searchParams: Promise<{ desde?: string; hasta?: string; sucursal?: string }>;
}) {
  const sp = await searchParams;
  const sucursalesRaw = await listSucursales();
  const sucursales = sucursalesRaw.filter((s) => s.estado === "activo").sort((a, b) => a.id - b.id);

  const {
    filtroError,
    useFiltroExplicito,
    apiDesde,
    apiHasta,
    apiSucursal,
    hayParamsFiltro,
    queryFiltro,
    desdeParsed,
    hastaParsed,
    sucursalParsed,
  } = resolveAdminListadoFiltro(sp);

  const [rows, totales] = await Promise.all([
    listBajasAdmin({
      fechaDesde: apiDesde,
      fechaHasta: apiHasta,
      sucursalId: apiSucursal,
      limit: 500,
    }),
    sumTotalesBajasAdminEnRango(apiDesde, apiHasta, apiSucursal),
  ]);

  const nombreSucursalActiva =
    apiSucursal == null ? null : sucursales.find((s) => s.id === apiSucursal)?.nombre ?? null;

  return (
    <AdminPageShell
      backHref="/admin"
      backLabel="Inicio admin"
      title="Historial de bajas de inventario"
      description="Consultá las salidas por baja registradas: fecha, sucursal, quién la registró, motivo y qué productos salieron del inventario."
    >
      <BajasInventarioNavTabs />

      <form
        method="get"
        className="mb-6 flex flex-col gap-4 rounded-xl border border-white/10 bg-slate-950/40 p-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <div>
          <label htmlFor="filtro-sucursal" className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Sucursal
          </label>
          <select
            id="filtro-sucursal"
            name="sucursal"
            defaultValue={sucursalParsed ?? ""}
            className="mt-1 min-w-[12rem] rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white outline-none focus:border-rose-500/40"
          >
            <option value="">Todas las sucursales</option>
            {sucursales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filtro-desde" className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Desde
          </label>
          <input
            id="filtro-desde"
            type="date"
            name="desde"
            defaultValue={desdeParsed ?? ""}
            className="mt-1 rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-sm font-mono text-white outline-none focus:border-rose-500/40"
          />
        </div>
        <div>
          <label htmlFor="filtro-hasta" className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Hasta
          </label>
          <input
            id="filtro-hasta"
            type="date"
            name="hasta"
            defaultValue={hastaParsed ?? ""}
            className="mt-1 rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-sm font-mono text-white outline-none focus:border-rose-500/40"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500"
          >
            Filtrar
          </button>
          {hayParamsFiltro ? (
            <Link
              href="/admin/bajas-inventario/historial"
              className="inline-flex items-center rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-300 hover:bg-white/5"
            >
              Limpiar
            </Link>
          ) : null}
        </div>
      </form>

      {filtroError ? (
        <p className="mb-4 rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-sm text-rose-100" role="alert">
          {filtroError}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">
          {useFiltroExplicito
            ? "No hay bajas de inventario en el período elegido."
            : "No hay bajas de inventario registradas en los últimos 30 días."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <p className="border-b border-white/10 bg-black/20 px-4 py-2 text-xs text-slate-500">
            {useFiltroExplicito ? (
              <>
                Del <span className="font-mono text-slate-300">{apiDesde}</span> al{" "}
                <span className="font-mono text-slate-300">{apiHasta}</span>
                {nombreSucursalActiva ? (
                  <>
                    {" "}
                    · sucursal <span className="text-slate-300">{nombreSucursalActiva}</span>
                  </>
                ) : null}
                : {rows.length} baja{rows.length === 1 ? "" : "s"}
              </>
            ) : (
              <>
                Últimos 30 días ({apiDesde} al {apiHasta}): {rows.length} baja
                {rows.length === 1 ? "" : "s"}. Usá el filtro arriba para otro rango.
              </>
            )}
          </p>
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-white/10 bg-black/25 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Fecha</th>
                <th className="px-4 py-3 font-medium">Sucursal</th>
                <th className="px-4 py-3 font-medium">Registrado por</th>
                <th className="px-4 py-3 font-medium text-right">Productos</th>
                <th className="px-4 py-3 font-medium">Motivo / Nota</th>
                <th className="px-4 py-3 font-medium text-right">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((r) => (
                <tr key={r.referenciaId} className="text-slate-300 hover:bg-white/[0.02]">
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-400">
                    {r.fecha.toLocaleString("es-BO", formatoMostrarFechaHoraBo)}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-200">
                    {r.sucursalNombre}
                  </td>
                  <td className="px-4 py-3 text-slate-300">{r.usuarioNombre}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-400">
                    {r.cantidadLineas} línea{r.cantidadLineas === 1 ? "" : "s"}
                    <span className="mt-0.5 block text-[11px] text-slate-500">{r.cantidadUnidades} u.</span>
                  </td>
                  <td className="max-w-[260px] px-4 py-3 text-xs" title={r.motivo ?? r.notaOriginal ?? undefined}>
                    {r.tieneMotivo && r.motivo ? (
                      <span className="inline-block rounded-md bg-rose-500/15 px-2 py-1 font-medium text-rose-200 ring-1 ring-rose-500/30 truncate max-w-full">
                        {r.motivo}
                      </span>
                    ) : (
                      <span className="text-slate-500 italic">Sin motivo especificado</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/bajas-inventario/${r.referenciaId}${queryFiltro}`}
                      className="inline-flex rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-100 ring-1 ring-rose-500/30 hover:bg-rose-500/25"
                    >
                      Ver detalle
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!filtroError && totales.cantidad > 0 ? (
            <div className="border-t border-rose-500/30 bg-gradient-to-r from-rose-950/40 to-slate-950/40 px-4 py-4 sm:px-6">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                Resumen del período
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-50">
                {totales.cantidad}{" "}
                <span className="text-base font-normal text-slate-400">
                  baja{totales.cantidad === 1 ? "" : "s"} de inventario
                </span>
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {totales.cantidadLineas} líneas de producto · {totales.cantidadUnidades} unidades dadas de baja
                {nombreSucursalActiva ? ` (sucursal ${nombreSucursalActiva})` : ""}.
              </p>
            </div>
          ) : null}
        </div>
      )}
    </AdminPageShell>
  );
}
