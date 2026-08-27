"use client";

import { ProductoQrImagenesControls } from "@/app/admin/productos/_components/producto-qr-imagenes-controls";
import type { VentaCatalogoApiRow } from "@/lib/types/venta-vendedor-catalogo";
import { ShoppingCart } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

const COL_MIN = 40;
/** Columnas fijas antes de sucursales, sin Precio Tope. */
const FIXED_CORE = 10;

function defaultColWidths(numSucursales: number, conAccion: boolean, topeAlFinal: boolean): number[] {
  const base = topeAlFinal
    ? [88, 88, 120, 360, 60, 80, 80, 52, 88, 88]
    : [88, 88, 120, 360, 60, 80, 80, 52, 88, 88, 72];
  const porSuc = 52;
  const mid = conAccion ? [64, 104] : [64];
  const tail = topeAlFinal ? [...mid, 88] : mid;
  return [...base, ...Array(Math.max(0, numSucursales)).fill(porSuc), ...tail];
}

const cellPad = "px-2 py-1.5";
const borderR = "border-r border-amber-500/35";

function fmtMoneda(s: string | null, dec: number): string {
  if (s == null || s === "") return "—";
  const n = Number(s);
  return Number.isFinite(n) ? n.toFixed(dec) : "—";
}

function stockMi(row: VentaCatalogoApiRow, miSucursalId: number): number {
  return row.stocksPorSucursal.find((x) => x.sucursalId === miSucursalId)?.stock ?? 0;
}

function filaTone(row: VentaCatalogoApiRow, miSucursalId: number): string {
  const mi = stockMi(row, miSucursalId);
  if (mi > 0) return "bg-emerald-950/25 text-slate-200";
  if (row.stock_total > 0) return "bg-amber-950/15 text-slate-300";
  return "bg-slate-950/40 text-slate-500";
}

export function VentaCatalogoTabla({
  miSucursalId,
  sucursales,
  rows,
  loading,
  sinConsulta,
  onAgregar,
  /** Cotizaciones: se puede agregar aunque no haya stock en la sucursal. */
  permitirSinStock = false,
  /** En catálogo de consulta: Precio Tope va al final. */
  precioTopeAlFinal = false,
}: {
  miSucursalId: number;
  sucursales: { id: number; nombre: string }[];
  rows: VentaCatalogoApiRow[];
  loading: boolean;
  /** true = todavía no se pulsó «Buscar» */
  sinConsulta: boolean;
  onAgregar?: (row: VentaCatalogoApiRow) => void;
  permitirSinStock?: boolean;
  precioTopeAlFinal?: boolean;
}) {
  const mostrarAccion = onAgregar != null;
  const nSuc = sucursales.length;
  const fixedCols = precioTopeAlFinal ? FIXED_CORE : FIXED_CORE + 1;
  const nCols = fixedCols + nSuc + 1 + (mostrarAccion ? 1 : 0) + (precioTopeAlFinal ? 1 : 0);
  const sucStart = fixedCols;
  const totalCol = fixedCols + nSuc;
  const accionCol = mostrarAccion ? totalCol + 1 : -1;
  const topeCol = precioTopeAlFinal
    ? (mostrarAccion ? accionCol + 1 : totalCol + 1)
    : FIXED_CORE;

  const [colWidths, setColWidths] = useState<number[]>(() =>
    defaultColWidths(nSuc, mostrarAccion, precioTopeAlFinal)
  );

  useEffect(() => {
    setColWidths((prev) =>
      prev.length === nCols ? prev : defaultColWidths(nSuc, mostrarAccion, precioTopeAlFinal)
    );
  }, [nCols, nSuc, mostrarAccion, precioTopeAlFinal]);

  const resizeDragRef = useRef<{ index: number; startX: number; startWidth: number } | null>(null);
  const columnResizeMoveRef = useRef<(e: MouseEvent) => void>(() => {});
  const columnResizeEndRef = useRef<() => void>(() => {});

  const tablaAnchoPx = useMemo(() => colWidths.reduce((a, w) => a + w, 0), [colWidths]);

  const stableColumnResizeMove = useCallback((e: MouseEvent) => {
    columnResizeMoveRef.current(e);
  }, []);

  const stableColumnResizeEnd = useCallback(() => {
    columnResizeEndRef.current();
  }, []);

  const onColumnResizeMove = useCallback((e: MouseEvent) => {
    const d = resizeDragRef.current;
    if (!d) return;
    const delta = e.clientX - d.startX;
    const nw = Math.max(COL_MIN, Math.round(d.startWidth + delta));
    setColWidths((prev) => {
      if (prev[d.index] === nw) return prev;
      const next = [...prev];
      next[d.index] = nw;
      return next;
    });
  }, []);

  const onColumnResizeEnd = useCallback(() => {
    resizeDragRef.current = null;
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    document.removeEventListener("mousemove", stableColumnResizeMove);
    document.removeEventListener("mouseup", stableColumnResizeEnd);
  }, [stableColumnResizeMove, stableColumnResizeEnd]);

  useLayoutEffect(() => {
    columnResizeMoveRef.current = onColumnResizeMove;
    columnResizeEndRef.current = onColumnResizeEnd;
  }, [onColumnResizeMove, onColumnResizeEnd]);

  const beginColumnResize = useCallback(
    (e: React.MouseEvent, colIndex: number) => {
      e.preventDefault();
      e.stopPropagation();
      resizeDragRef.current = {
        index: colIndex,
        startX: e.clientX,
        startWidth: colWidths[colIndex],
      };
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      document.addEventListener("mousemove", stableColumnResizeMove);
      document.addEventListener("mouseup", stableColumnResizeEnd);
    },
    [colWidths, stableColumnResizeMove, stableColumnResizeEnd]
  );

  const resizeHandle = useCallback(
    (colIndex: number, label: string) => (
      <span
        className="absolute right-0 top-0 z-20 h-full w-4 min-w-[14px] max-w-[18px] cursor-col-resize hover:bg-amber-500/35 active:bg-amber-500/50"
        style={{ transform: "translateX(50%)" }}
        onMouseDown={(e) => beginColumnResize(e, colIndex)}
        onClick={(e) => e.stopPropagation()}
        role="separator"
        aria-orientation="vertical"
        aria-label={`Redimensionar columna ${label || colIndex + 1}`}
      />
    ),
    [beginColumnResize]
  );

  const colSpan = nCols;

  const labelAt = useCallback(
    (i: number): string => {
      if (i === 0) return "Img / QR";
      if (i === 1) return "Código";
      if (i === 2) return "Medida";
      if (i === 3) return "Nombre";
      if (i === 4) return "Repuesto";
      if (i === 5) return "Procedencia";
      if (i === 6) return "Marca";
      if (i === 7) return "Unidad";
      if (i === 8) return "P. venta USD";
      if (i === 9) return "Precio Lista";
      if (!precioTopeAlFinal && i === 10) return "Precio Tope";
      if (i >= sucStart && i < sucStart + nSuc) {
        const s = sucursales[i - sucStart];
        return s ? s.nombre.slice(0, 24) : `Sucursal ${i - sucStart + 1}`;
      }
      if (i === totalCol) return "Total";
      if (mostrarAccion && i === accionCol) return "Acción";
      if (i === topeCol) return "Precio Tope";
      return `col-${i}`;
    },
    [accionCol, mostrarAccion, nSuc, precioTopeAlFinal, sucStart, sucursales, topeCol, totalCol]
  );

  return (
    <div className="max-h-[min(70dvh,640px)] overflow-auto rounded-2xl border border-amber-500/20 bg-slate-900/40 overscroll-contain">
      <table
        className="table-fixed border-collapse border border-amber-500/30 text-left text-xs"
        style={{ width: tablaAnchoPx, minWidth: tablaAnchoPx }}
      >
        <colgroup>
          {colWidths.map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
        <thead className="sticky top-0 z-[1] border-b-2 border-amber-500/45 bg-slate-950/95 text-[10px] font-semibold uppercase tracking-wide text-slate-500 shadow-sm shadow-black/20">
          <tr>
            <th className={`${cellPad} ${borderR} relative select-none text-center`} title="Arrastrá el borde derecho para ancho">
              Img / QR
              {resizeHandle(0, "Img / QR")}
            </th>
            <th className={`${cellPad} ${borderR} relative select-none`}>
              Código
              {resizeHandle(1, "Código")}
            </th>
            <th className={`${cellPad} ${borderR} relative select-none`}>
              Medida
              {resizeHandle(2, "Medida")}
            </th>
            <th className={`${cellPad} ${borderR} relative select-none`}>
              Nombre
              {resizeHandle(3, "Nombre")}
            </th>
            <th className={`${cellPad} ${borderR} relative select-none`}>
              Repuesto
              {resizeHandle(4, "Repuesto")}
            </th>
            <th className={`${cellPad} ${borderR} relative select-none`}>
              Procedencia
              {resizeHandle(5, "Procedencia")}
            </th>
            <th className={`${cellPad} ${borderR} relative select-none`}>
              Marca
              {resizeHandle(6, "Marca")}
            </th>
            <th className={`${cellPad} ${borderR} relative select-none`}>
              Unidad
              {resizeHandle(7, "Unidad")}
            </th>
            <th className={`${cellPad} ${borderR} relative select-none text-right`}>
              P. venta USD
              {resizeHandle(8, "P. venta USD")}
            </th>
            <th className={`${cellPad} ${borderR} relative select-none text-right`}>
              Precio Lista
              {resizeHandle(9, "Precio Lista")}
            </th>
            {!precioTopeAlFinal ? (
              <th className={`${cellPad} ${borderR} relative select-none text-right`}>
                Precio Tope
                {resizeHandle(10, "Precio Tope")}
              </th>
            ) : null}
            {sucursales.map((s, si) => {
              const i = sucStart + si;
              return (
                <th
                  key={s.id}
                  className={`${cellPad} ${borderR} relative select-none text-center font-medium normal-case leading-tight text-slate-300 ${
                    s.id === miSucursalId ? "bg-amber-500/10 text-amber-100/95" : ""
                  }`}
                  title={
                    s.id === miSucursalId
                      ? permitirSinStock
                        ? "Tu sucursal (solo referencia en cotización)"
                        : "Tu sucursal (solo acá podés descontar stock)"
                      : s.nombre
                  }
                >
                  <span className="line-clamp-3 break-words">{s.nombre}</span>
                  {resizeHandle(i, s.nombre)}
                </th>
              );
            })}
            <th className={`${cellPad} ${borderR} relative select-none text-center`}>
              Total
              {resizeHandle(totalCol, "Total")}
            </th>
            {mostrarAccion ? (
              <th className={`${cellPad} ${borderR} relative select-none text-right`}>
                Acción
                {resizeHandle(accionCol, "Acción")}
              </th>
            ) : null}
            {precioTopeAlFinal ? (
              <th className={`${cellPad} ${borderR} relative select-none text-right`}>
                Precio Tope
                {resizeHandle(topeCol, "Precio Tope")}
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-amber-500/20">
          {loading ? (
            <tr>
              <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-slate-500">
                Buscando…
              </td>
            </tr>
          ) : sinConsulta ? (
            <tr>
              <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-slate-500">
                {permitirSinStock
                  ? "Elegí filtros y pulsá «Buscar» para ver productos, precios y stock (solo referencia)."
                  : "Elegí filtros y pulsá «Buscar» para ver productos, precios y stock por sucursal."}
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-slate-500">
                Sin resultados. Probá otro filtro o modo de stock.
              </td>
            </tr>
          ) : (
            rows.map((r, idx) => {
              const mi = stockMi(r, miSucursalId);
              const puede = permitirSinStock || mi > 0;
              const tone = permitirSinStock ? "bg-slate-950/30 text-slate-200" : filaTone(r, miSucursalId);
              const stripe = idx % 2 === 0 ? "" : "brightness-[0.98]";
              const qrPayload = (r.qr_payload ?? "").trim() || r.codigo;
              const descQr = (r.descripcion ?? "").trim() || r.nombre;
              return (
                <tr key={r.id} className={`${tone} ${stripe}`}>
                  <td className={`${cellPad} ${borderR} relative whitespace-nowrap`}>
                    <ProductoQrImagenesControls
                      codigo={r.codigo}
                      qrPayload={qrPayload}
                      descripcion={descQr}
                      medida={r.medida}
                      repuesto={r.repuesto}
                      imagenesUrls={Array.isArray(r.imagenes_urls) ? r.imagenes_urls : []}
                      onOpenInteraction={(e) => e.stopPropagation()}
                    />
                    {resizeHandle(0, labelAt(0))}
                  </td>
                  <td className={`${cellPad} ${borderR} relative truncate font-mono`}>
                    {r.codigo}
                    {resizeHandle(1, labelAt(1))}
                  </td>
                  <td className={`${cellPad} ${borderR} relative truncate text-[11px] font-mono`} title={r.medida ?? ""}>
                    {r.medida ?? "—"}
                    {resizeHandle(2, labelAt(2))}
                  </td>
                  <td className={`${cellPad} ${borderR} relative truncate font-medium`} title={r.nombre}>
                    {r.nombre}
                    {resizeHandle(3, labelAt(3))}
                  </td>
                  <td className={`${cellPad} ${borderR} relative truncate`} title={r.repuesto ?? ""}>
                    {r.repuesto ?? "—"}
                    {resizeHandle(4, labelAt(4))}
                  </td>
                  <td className={`${cellPad} ${borderR} relative truncate`} title={r.procedencia ?? ""}>
                    {r.procedencia ?? "—"}
                    {resizeHandle(5, labelAt(5))}
                  </td>
                  <td className={`${cellPad} ${borderR} relative truncate`} title={r.marca_auto ?? ""}>
                    {r.marca_auto ?? "—"}
                    {resizeHandle(6, labelAt(6))}
                  </td>
                  <td className={`${cellPad} ${borderR} relative truncate`} title={r.unidad ?? ""}>
                    {r.unidad ?? "—"}
                    {resizeHandle(7, labelAt(7))}
                  </td>
                  <td className={`${cellPad} ${borderR} relative truncate text-right font-mono`}>
                    {fmtMoneda(r.precio_venta_lista_usd, 4)}
                    {resizeHandle(8, labelAt(8))}
                  </td>
                  <td className={`${cellPad} ${borderR} relative truncate text-right font-mono`}>
                    {fmtMoneda(r.precio_venta_lista_bs, 2)}
                    {resizeHandle(9, labelAt(9))}
                  </td>
                  {!precioTopeAlFinal ? (
                    <td className={`${cellPad} ${borderR} relative truncate text-right font-mono`}>
                      {fmtMoneda(r.punto_tope, 2)}
                      {resizeHandle(10, labelAt(10))}
                    </td>
                  ) : null}
                  {sucursales.map((s, si) => {
                    const i = sucStart + si;
                    const q = r.stocksPorSucursal.find((x) => x.sucursalId === s.id)?.stock ?? 0;
                    const esMi = s.id === miSucursalId;
                    return (
                      <td
                        key={s.id}
                        className={`${cellPad} ${borderR} relative text-center font-mono ${
                          esMi ? "bg-amber-500/5 font-semibold" : ""
                        }`}
                      >
                        {q}
                        {resizeHandle(i, labelAt(i))}
                      </td>
                    );
                  })}
                  <td className={`${cellPad} ${borderR} relative text-center font-mono font-semibold`}>
                    {r.stock_total}
                    {resizeHandle(totalCol, labelAt(totalCol))}
                  </td>
                  {mostrarAccion && onAgregar ? (
                    <td className={`${cellPad} ${borderR} relative text-right`}>
                      <button
                        type="button"
                        disabled={!puede}
                        title={
                          permitirSinStock
                            ? "Agregar a la cotización (el stock no limita el presupuesto)"
                            : puede
                              ? "Agregar al carrito (stock en tu sucursal)"
                              : "Sin stock en tu sucursal; pedí traspaso o venda desde la sucursal que tenga."
                        }
                        onClick={() => onAgregar(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-100 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" strokeWidth={2} />
                        Agregar
                      </button>
                      {resizeHandle(accionCol, labelAt(accionCol))}
                    </td>
                  ) : null}
                  {precioTopeAlFinal ? (
                    <td className={`${cellPad} ${borderR} relative truncate text-right font-mono`}>
                      {fmtMoneda(r.punto_tope, 2)}
                      {resizeHandle(topeCol, labelAt(topeCol))}
                    </td>
                  ) : null}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
