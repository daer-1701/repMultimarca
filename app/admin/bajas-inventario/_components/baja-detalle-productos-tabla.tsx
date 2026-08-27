import type { BajaDetalleLineaRow } from "@/lib/data/bajas-inventario-listado";

const cellPad = "border-b border-rose-500/20 border-r border-rose-500/30 px-2 py-2 align-top text-xs";

export function BajaDetalleProductosTabla({ lineas }: { lineas: BajaDetalleLineaRow[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-rose-500/25 bg-slate-900/40">
      <table className="w-full min-w-[880px] border-collapse border border-rose-500/30 text-left text-xs">
        <thead className="border-b-2 border-rose-500/40 bg-slate-950/95 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className={`${cellPad} whitespace-nowrap`}>Código</th>
            <th className={`${cellPad} whitespace-nowrap`}>Cód. pieza</th>
            <th className={`${cellPad} whitespace-nowrap`}>Medida</th>
            <th className={`${cellPad} min-w-[180px]`}>Nombre</th>
            <th className={`${cellPad} min-w-[120px]`}>Repuesto</th>
            <th className={`${cellPad} whitespace-nowrap`}>Unidad</th>
            <th className={`${cellPad} w-24 border-r-0 text-right whitespace-nowrap`}>Cantidad dada de baja</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rose-500/20">
          {lineas.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                Sin productos en esta baja.
              </td>
            </tr>
          ) : (
            lineas.map((ln) => (
              <tr key={ln.movimientoId} className="bg-slate-950/25 hover:bg-rose-950/20">
                <td className={`${cellPad} font-mono text-rose-100`}>{ln.codigo}</td>
                <td className={`${cellPad} font-mono text-slate-300`}>{ln.codigoPieza}</td>
                <td className={`${cellPad} text-slate-300`}>{ln.medida}</td>
                <td className={`${cellPad} text-slate-100`}>{ln.nombre}</td>
                <td className={`${cellPad} text-slate-400`}>{ln.repuesto ?? "—"}</td>
                <td className={`${cellPad} text-slate-400`}>{ln.unidad ?? "—"}</td>
                <td className={`${cellPad} border-r-0 text-right font-mono tabular-nums text-rose-100 font-semibold`}>
                  {ln.cantidad}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
