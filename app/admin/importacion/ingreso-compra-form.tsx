"use client";

import { AdminButtonLink } from "@/app/admin/_components/admin-button-link";
import { ProductoQrImagenesControls } from "@/app/admin/productos/_components/producto-qr-imagenes-controls";
import {
  costoConFleteUsd,
  precioVentaDesdeCompraUsd,
  utilidadDesdePreciosUsd,
} from "@/lib/precio-utilidad";
import { AlertTriangle, CheckCircle2, Trash2, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";

const inp =
  "w-full min-w-0 rounded border border-white/10 bg-slate-950/80 px-2 py-1.5 text-xs text-white outline-none focus:border-sky-500/50";
const inpNum = `${inp} font-mono`;
const cellPad = "border-b border-white/5 px-2 py-2 align-top";

type SucursalOpt = { id: number; nombre: string };

type ProductoBusqueda = {
  id: number;
  codigo: string;
  codigo_pieza: string | null;
  nombre: string;
  qr_payload: string;
  medida: string | null;
  marca_auto: string | null;
  especificacion: string | null;
  repuesto: string | null;
  descripcion: string | null;
  precio_venta_lista_bs: string | null;
  precio_venta_lista_usd: string | null;
  porcentaje_utilidad: string | null;
  punto_tope: string | null;
};

type LineState = {
  key: string;
  productoId: number | null;
  codigoLabel: string;
  nombreLabel: string;
  busqueda: string;
  resultados: ProductoBusqueda[];
  buscando: boolean;
  imagenPreview: string;
  codigoPieza: string;
  cantidad: string;
  precioCompraBs: string;
  precioCompraUsd: string;
  precioVentaBs: string;
  precioVentaUsd: string;
  porcentajeUtilidad: string;
  puntoTope: string;
  qrPayload: string;
  medida: string;
  descripcion: string;
  repuesto: string;
  imagenesText: string;
  reemplazarImagenes: boolean;
};

function emptyLine(): LineState {
  return {
    key: typeof crypto !== "undefined" ? crypto.randomUUID() : String(Math.random()),
    productoId: null,
    codigoLabel: "",
    nombreLabel: "",
    busqueda: "",
    resultados: [],
    buscando: false,
    imagenPreview: "",
    codigoPieza: "",
    cantidad: "1",
    precioCompraBs: "",
    precioCompraUsd: "",
    precioVentaBs: "",
    precioVentaUsd: "",
    porcentajeUtilidad: "",
    puntoTope: "",
    qrPayload: "",
    medida: "",
    descripcion: "",
    repuesto: "",
    imagenesText: "",
    reemplazarImagenes: false,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

function parseNumOrNull(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}


function fmt(n: number, d: number): string {
  return d === 2 ? round2(n).toFixed(2) : round4(n).toFixed(4);
}

/** Texto para la columna descripción del ingreso: prioriza descripción y, si falta, usa nombre. */
function imagenesUrlsDesdeTexto(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function descripcionTextoParaLinea(
  descripcion: string | null | undefined,
  nombre: string | null | undefined
): string {
  const d = descripcion?.trim();
  if (d) return d;
  const n = nombre?.trim();
  return n ?? "";
}

/** Anchos iniciales (px); se pueden estirar arrastrando el borde derecho del encabezado. */
const DEFAULT_INGRESO_COL_WIDTHS = [
  80, 200, 128, 88, 220, 120, 72, 112, 104, 104, 64, 64, 96, 120, 48,
];

const INGRESO_COL_LABELS = [
  "Img / QR",
  "Cód. barra",
  "Cód. pieza",
  "Medida",
  "Descripción",
  "Repuesto",
  "Ítems",
  "P/Compra USD",
  "P/Venta USD",
  "P/Venta Bs",
  "% Flete",
  "% Util.",
  "P/Tope",
  "Subtotal",
  "",
] as const;

const COL_MIN = 40;

export function IngresoCompraForm({
  sucursales,
  tipoCambio,
}: {
  sucursales: SucursalOpt[];
  tipoCambio: { id: number; valor_bs_por_usd: number } | null;
}) {
  const [sucursalId, setSucursalId] = useState(sucursales[0]?.id ? String(sucursales[0].id) : "");
  const [proveedorNombre, setProveedorNombre] = useState("");
  const [tipoPago, setTipoPago] = useState<string>("efectivo");
  /** % flete sobre precio compra USD (ej. 50 → costo = compra × 1,5). */
  const [pctFleteGlobal, setPctFleteGlobal] = useState("0");
  const [pctUtilidadGlobal, setPctUtilidadGlobal] = useState("0");
  const [lines, setLines] = useState<LineState[]>(() => [emptyLine()]);
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [colWidths, setColWidths] = useState<number[]>(() => [...DEFAULT_INGRESO_COL_WIDTHS]);
  const resizeDragRef = useRef<{ index: number; startX: number; startWidth: number } | null>(null);
  const compraFlashRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!msg) return;
    window.scrollTo({ top: 0, behavior: "smooth" });
    compraFlashRef.current?.focus();
  }, [msg]);

  const tcVal = tipoCambio?.valor_bs_por_usd ?? 0;
  const tablaAnchoPx = useMemo(() => colWidths.reduce((a, w) => a + w, 0), [colWidths]);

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
    document.removeEventListener("mousemove", onColumnResizeMove);
    document.removeEventListener("mouseup", onColumnResizeEnd);
  }, [onColumnResizeMove]);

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
      document.addEventListener("mousemove", onColumnResizeMove);
      document.addEventListener("mouseup", onColumnResizeEnd);
    },
    [colWidths, onColumnResizeMove, onColumnResizeEnd]
  );

  const tcFmt = tcVal > 0 ? fmt(tcVal, 4).replace(/\.?0+$/, "") : "—";

  const resumenLineas = useMemo(() => {
    type R = {
      subUsd: number;
      subBs: number;
      fleteUsd: number;
      fleteBs: number;
      totUsd: number;
      totBs: number;
      landedUsd: number;
    };
    const porKey: Record<string, R | null> = {};
    let sumSubUsd = 0;
    let sumSubBs = 0;
    let sumFleteUsd = 0;
    let sumFleteBs = 0;
    let totalUsd = 0;
    let totalBs = 0;
    const fletePct = Math.max(0, Number(pctFleteGlobal) || 0);

    for (const line of lines) {
      if (line.productoId == null) {
        porKey[line.key] = null;
        continue;
      }
      const cant = Math.max(0, Math.trunc(Number(line.cantidad) || 0));
      const baseUsd = parseNumOrNull(line.precioCompraUsd);
      if (cant < 1 || baseUsd == null) {
        porKey[line.key] = null;
        continue;
      }
      const landedUsd = costoConFleteUsd(baseUsd, fletePct);
      const subUsd = round4(cant * baseUsd);
      const subBs = tcVal > 0 ? round2(subUsd * tcVal) : 0;
      const fleteUsd = round4(cant * baseUsd * (fletePct / 100));
      const fleteBs = tcVal > 0 ? round2(fleteUsd * tcVal) : 0;
      const totUsd = round4(cant * landedUsd);
      const totBs = tcVal > 0 ? round2(totUsd * tcVal) : 0;

      sumSubUsd = round4(sumSubUsd + subUsd);
      sumSubBs = round2(sumSubBs + subBs);
      sumFleteUsd = round4(sumFleteUsd + fleteUsd);
      sumFleteBs = round2(sumFleteBs + fleteBs);
      totalUsd = round4(totalUsd + totUsd);
      totalBs = round2(totalBs + totBs);

      porKey[line.key] = { subUsd, subBs, fleteUsd, fleteBs, totUsd, totBs, landedUsd };
    }

    const qtyTotal = lines.reduce((s, l) => {
      if (l.productoId == null) return s;
      const c = Math.trunc(Number(l.cantidad) || 0);
      return s + (c >= 1 && parseNumOrNull(l.precioCompraUsd) != null ? c : 0);
    }, 0);

    return {
      porKey,
      sumSubUsd: round4(sumSubUsd),
      sumSubBs: round2(sumSubBs),
      fletePct,
      fleteTotalUsd: round4(sumFleteUsd),
      fleteTotalBs: round2(sumFleteBs),
      totalUsd: round4(totalUsd),
      totalBs: round2(totalBs),
      qtyTotal,
    };
  }, [lines, pctFleteGlobal, tcVal]);

  const itemsValidos = useMemo(
    () => lines.filter((l) => l.productoId != null && parseNumOrNull(l.precioCompraUsd) != null).length,
    [lines]
  );

  /**
   * Recalcula precios. Por defecto cada línea usa su propio % util.
   * `utilForAll` solo cuando el usuario cambia el % utilidad global.
   */
  function recalcPreciosLineas(
    fleteStr: string,
    targetLines: LineState[],
    utilForAll?: string
  ): LineState[] {
    const fletePct = Math.max(0, Number(fleteStr) || 0);
    return targetLines.map((line) => {
      const utilStr = utilForAll != null ? utilForAll : line.porcentajeUtilidad;
      if (line.productoId == null) {
        return utilForAll != null ? { ...line, porcentajeUtilidad: utilStr } : line;
      }
      const utilPct = Number(String(utilStr).replace(",", ".")) || 0;
      const baseUsd = parseNumOrNull(line.precioCompraUsd);
      if (baseUsd == null || tcVal <= 0) {
        return utilForAll != null ? { ...line, porcentajeUtilidad: utilStr } : line;
      }
      const { precioVentaUsd, precioVentaBs } = precioVentaDesdeCompraUsd(
        baseUsd,
        utilPct,
        tcVal,
        fletePct
      );
      return {
        ...line,
        porcentajeUtilidad: utilStr,
        precioCompraBs: fmt(round2(baseUsd * tcVal), 2),
        precioVentaUsd,
        precioVentaBs,
      };
    });
  }

  function updateLine(key: string, patch: Partial<LineState>) {
    setLines((prev) => {
      const next = prev.map((l) => (l.key === key ? { ...l, ...patch } : l));
      const line = next.find((l) => l.key === key);
      if (!line) return next;

      if ("precioCompraUsd" in patch && line.productoId != null) {
        const pUsd = parseNumOrNull(line.precioCompraUsd);
        const merged = next.map((l) => {
          if (l.key !== key) return l;
          const updated = { ...l };
          if (pUsd != null && tcVal > 0) {
            const pBs = round2(pUsd * tcVal);
            updated.precioCompraBs = fmt(pBs, 2);
          } else if (pUsd == null) {
            updated.precioCompraBs = "";
          }
          return updated;
        });
        return recalcPreciosLineas(pctFleteGlobal, merged);
      }

      if ("precioVentaBs" in patch && line.productoId != null) {
        const vBs = parseNumOrNull(line.precioVentaBs);
        const updated = { ...line };
        if (vBs != null && tcVal > 0) {
          const vUsd = round4(vBs / tcVal);
          updated.precioVentaUsd = fmt(vUsd, 4);
          const baseUsd = parseNumOrNull(line.precioCompraUsd);
          if (baseUsd != null && baseUsd > 0) {
            const fletePct = Math.max(0, Number(pctFleteGlobal) || 0);
            updated.porcentajeUtilidad = fmt(utilidadDesdePreciosUsd(baseUsd, vUsd, fletePct), 2);
          }
        }
        return next.map((l) => (l.key === key ? updated : l));
      }

      if ("precioVentaUsd" in patch && line.productoId != null) {
        const vUsd = parseNumOrNull(line.precioVentaUsd);
        const updated = { ...line };
        if (vUsd != null && tcVal > 0) {
          updated.precioVentaBs = fmt(round2(vUsd * tcVal), 2);
          const baseUsd = parseNumOrNull(line.precioCompraUsd);
          if (baseUsd != null && baseUsd > 0) {
            const fletePct = Math.max(0, Number(pctFleteGlobal) || 0);
            updated.porcentajeUtilidad = fmt(utilidadDesdePreciosUsd(baseUsd, vUsd, fletePct), 2);
          }
        }
        return next.map((l) => (l.key === key ? updated : l));
      }

      if ("porcentajeUtilidad" in patch && line.productoId != null) {
        const baseUsd = parseNumOrNull(line.precioCompraUsd);
        const uStr = String(line.porcentajeUtilidad).trim().replace(",", ".");
        const uRaw = Number(uStr);
        const updated = { ...line };
        if (baseUsd != null && tcVal > 0 && uStr !== "" && Number.isFinite(uRaw)) {
          const fletePct = Math.max(0, Number(pctFleteGlobal) || 0);
          const { precioVentaUsd, precioVentaBs } = precioVentaDesdeCompraUsd(
            baseUsd,
            uRaw,
            tcVal,
            fletePct
          );
          updated.precioVentaUsd = precioVentaUsd;
          updated.precioVentaBs = precioVentaBs;
        }
        return next.map((l) => (l.key === key ? updated : l));
      }

      if (
        ("cantidad" in patch || "precioCompraUsd" in patch) &&
        line.productoId != null &&
        parseNumOrNull(line.precioCompraUsd) != null &&
        tcVal > 0
      ) {
        return recalcPreciosLineas(pctFleteGlobal, next);
      }

      return next;
    });
  }

  const buscarProductos = useCallback(async (key: string, texto: string) => {
    const q = texto.trim();
    if (!q) {
      setLines((prev) =>
        prev.map((l) => (l.key === key ? { ...l, resultados: [], buscando: false } : l))
      );
      return;
    }
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, buscando: true } : l)));
    try {
      const res = await fetch(`/api/admin/productos/buscar?q=${encodeURIComponent(q)}&modo=barra`, {
        credentials: "same-origin",
      });
      const data = (await res.json()) as { productos?: ProductoBusqueda[] };
      const productos = data.productos ?? [];
      setLines((prev) =>
        prev.map((l) => (l.key === key ? { ...l, resultados: productos, buscando: false } : l))
      );
    } catch {
      setLines((prev) =>
        prev.map((l) => (l.key === key ? { ...l, resultados: [], buscando: false } : l))
      );
    }
  }, []);

  async function seleccionarProducto(key: string, p: ProductoBusqueda) {
    setLines((prev) => {
      const merged = prev.map((l) => {
        if (l.key !== key) return l;
        return {
          ...l,
          productoId: p.id,
          codigoLabel: p.codigo,
          nombreLabel: p.nombre,
          busqueda: "",
          resultados: [],
          codigoPieza: p.codigo_pieza ?? "",
          qrPayload: p.qr_payload ?? "",
          medida: p.medida ?? "",
          descripcion: descripcionTextoParaLinea(p.descripcion, p.nombre),
          repuesto: p.repuesto ?? "",
          precioVentaBs: p.precio_venta_lista_bs ?? "",
          precioVentaUsd: p.precio_venta_lista_usd ?? "",
          porcentajeUtilidad: pctUtilidadGlobal,
          puntoTope: p.punto_tope ?? "",
        };
      });
      return recalcPreciosLineas(pctFleteGlobal, merged);
    });

    try {
      const res = await fetch(`/api/admin/productos/${p.id}`, { credentials: "same-origin" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        producto: {
          nombre: string;
          codigo_pieza: string | null;
          qr_payload: string;
          medida: string | null;
          repuesto: string | null;
          especificacion: string | null;
          descripcion: string | null;
          precio_venta_lista_bs: string | null;
          precio_venta_lista_usd: string | null;
          porcentaje_utilidad: string | null;
          punto_tope: string | null;
        };
        imagenes: string[];
        ultimaCompra?: {
          precio_compra_unitario_bs: string | null;
          precio_compra_unitario_usd: string | null;
        } | null;
      };
      const pr = data.producto;
      const firstImg = data.imagenes[0] ?? "";
      const ultimaUsd = parseNumOrNull(data.ultimaCompra?.precio_compra_unitario_usd ?? "");
      const ultimaBs = parseNumOrNull(data.ultimaCompra?.precio_compra_unitario_bs ?? "");
      let precioCompraUsdAuto = "";
      if (ultimaUsd != null && ultimaUsd >= 0) {
        precioCompraUsdAuto = fmt(ultimaUsd, 4);
      } else if (ultimaBs != null && ultimaBs >= 0 && tcVal > 0) {
        precioCompraUsdAuto = fmt(round4(ultimaBs / tcVal), 4);
      }
      setLines((prev) => {
        const merged = prev.map((l) => {
          if (l.key !== key) return l;
          return {
            ...l,
            codigoPieza: pr.codigo_pieza ?? l.codigoPieza,
            qrPayload: pr.qr_payload ?? l.qrPayload,
            medida: pr.medida ?? "",
            descripcion: descripcionTextoParaLinea(pr.descripcion, pr.nombre),
            repuesto: pr.repuesto ?? l.repuesto,
            precioVentaBs: pr.precio_venta_lista_bs ?? l.precioVentaBs,
            precioVentaUsd: pr.precio_venta_lista_usd ?? l.precioVentaUsd,
            porcentajeUtilidad: pctUtilidadGlobal,
            puntoTope: pr.punto_tope ?? l.puntoTope,
            imagenPreview: firstImg,
            imagenesText: data.imagenes.join("\n"),
            ...(precioCompraUsdAuto
              ? {
                  precioCompraUsd: precioCompraUsdAuto,
                  precioCompraBs:
                    tcVal > 0
                      ? fmt(round2((parseNumOrNull(precioCompraUsdAuto) ?? 0) * tcVal), 2)
                      : l.precioCompraBs,
                }
              : {}),
          };
        });
        return recalcPreciosLineas(pctFleteGlobal, merged);
      });
    } catch {
      /* ignore */
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);

    if (!tipoCambio) {
      setErr("Registrá un tipo de cambio antes de ingresar compras.");
      return;
    }

    const sid = Number(sucursalId);
    const proveedorNombreLimpio = proveedorNombre.trim();
    if (!Number.isFinite(sid) || sid < 1) {
      setErr("Elegí sucursal destino del stock.");
      return;
    }
    if (!proveedorNombreLimpio) {
      setErr("Escribí el proveedor.");
      return;
    }

    const payloadLineas = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.productoId == null) continue;
      const cant = Math.trunc(Number(line.cantidad) || 0);
      const pUsd = parseNumOrNull(line.precioCompraUsd);
      if (cant < 1 || pUsd == null || pUsd < 0) {
        setErr(`Ítem ${i + 1}: completá cantidad y precio de compra (USD).`);
        return;
      }
      const pBs = tcVal > 0 ? round2(pUsd * tcVal) : 0;
      const imagenesUrls = line.imagenesText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      payloadLineas.push({
        productoId: line.productoId,
        cantidad: cant,
        precioCompraUnitBs: pBs,
        precioCompraUnitUsd: pUsd,
        precioVentaRefBs: parseNumOrNull(line.precioVentaBs),
        precioVentaRefUsd: parseNumOrNull(line.precioVentaUsd),
        porcentajeUtilidad: parseNumOrNull(line.porcentajeUtilidad),
        puntoTope: parseNumOrNull(line.puntoTope),
        qrPayload: line.qrPayload,
        medida: line.medida,
        descripcion: line.descripcion,
        repuesto: line.repuesto,
        codigoPiezaCatalogo: line.codigoPieza.trim() || null,
        imagenesUrls,
        reemplazarImagenes: line.reemplazarImagenes,
      });
    }

    if (!payloadLineas.length) {
      setErr("Agregá al menos un producto del catálogo. Si no existe, usá «Nuevo producto».");
      return;
    }

    setPending(true);
    try {
      const res = await fetch("/api/admin/compras/ingreso", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          sucursalId: sid,
          proveedorNombre: proveedorNombreLimpio,
          tipoPago,
          tipoCambioId: tipoCambio.id,
          tipoCambioSnapshot: tipoCambio.valor_bs_por_usd,
          numeroDocumento: null,
          observaciones: null,
          pctFlete: Math.max(0, Number(pctFleteGlobal) || 0),
          fleteTotalBsManual: null,
          lineas: payloadLineas,
        }),
      });
      const data = (await res.json()) as { error?: string; compraId?: number };
      if (!res.ok) {
        setErr(data.error ?? "Error al registrar");
        return;
      }
      setMsg(`Compra #${data.compraId} pendiente. Confirmala en Listado compras.`);
      setLines([emptyLine()]);
      setPctFleteGlobal("0");
      setPctUtilidadGlobal("0");
    } catch {
      setErr("No se pudo contactar al servidor.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AdminButtonLink href="/admin/productos/nueva" variant="secondary">
          + Nuevo producto
        </AdminButtonLink>
      </div>

      {err || msg ? (
        <div
          className="fixed inset-x-3 bottom-4 z-[200] flex justify-center sm:inset-x-auto sm:left-1/2 sm:right-auto sm:w-full sm:max-w-lg sm:-translate-x-1/2"
          role="presentation"
        >
          <div
            ref={msg && !err ? compraFlashRef : undefined}
            tabIndex={msg && !err ? -1 : undefined}
            className={`flex w-full max-w-lg items-start gap-3 rounded-2xl border-2 px-4 py-4 shadow-2xl backdrop-blur-md outline-none ${
              err
                ? "border-rose-400/70 bg-rose-950/95 text-rose-50 ring-4 ring-rose-500/30"
                : "border-emerald-400/70 bg-emerald-950/95 text-white ring-4 ring-emerald-500/35"
            }`}
            role="alert"
            aria-live={err ? "assertive" : "polite"}
          >
            {err ? (
              <>
                <AlertTriangle className="mt-0.5 h-8 w-8 shrink-0 text-rose-400" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-300">No se pudo completar</p>
                  <p className="mt-1 text-base font-semibold leading-snug">{err}</p>
                </div>
              </>
            ) : (
              <>
                <CheckCircle2 className="mt-0.5 h-9 w-9 shrink-0 text-emerald-400" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">Pendiente de confirmar</p>
                  <p className="mt-1 text-lg font-bold leading-snug">{msg}</p>
                </div>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setErr(null);
                setMsg(null);
              }}
              className="-m-1 shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Cerrar aviso"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      ) : null}

      {!tipoCambio ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-2 text-sm text-amber-100">
          Falta tipo de cambio.{" "}
          <a href="/admin/tipo-cambio" className="font-medium text-amber-200 underline">
            Cargar cotización
          </a>
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="rounded-xl border border-white/10 bg-slate-900/50 shadow-xl">
        {/* Cabecera estilo detalle compra */}
        <div className="border-b border-white/10 bg-slate-950/60 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">
              Detalle compra{" "}
              <span className="font-normal text-sky-300">
                ( TC : <span className="font-mono">{tcFmt}</span> )
              </span>
            </h2>
            <p className="text-sm text-slate-400">
              (<span className="font-mono text-slate-200">{itemsValidos}</span>) ítems
            </p>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6 xl:grid-cols-12">
            <div className="lg:col-span-2">
              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Sucursal stock *
              </label>
              <select
                required
                value={sucursalId}
                onChange={(e) => setSucursalId(e.target.value)}
                className={inp}
                disabled={pending || sucursales.length === 0}
              >
                {sucursales.length === 0 ? <option value="">—</option> : null}
                {sucursales.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Proveedor *
              </label>
              <input
                required
                value={proveedorNombre}
                onChange={(e) => setProveedorNombre(e.target.value)}
                className={inp}
                disabled={pending}
                placeholder="Escribí el nombre del proveedor"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Tipo pago *
              </label>
              <select
                value={tipoPago}
                onChange={(e) => setTipoPago(e.target.value)}
                className={`${inp} uppercase`}
                disabled={pending}
              >
                <option value="efectivo">Efectivo</option>
                <option value="qr">QR</option>
                <option value="tarjeta">Tarjeta</option>
                <option value="credito">Crédito</option>
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                % Flete (s/ P. compra USD)
              </label>
              <input
                value={pctFleteGlobal}
                onChange={(e) => {
                  const v = e.target.value;
                  setPctFleteGlobal(v);
                  setLines((prev) => recalcPreciosLineas(v, prev));
                }}
                className={inpNum}
                disabled={pending}
                inputMode="decimal"
                placeholder="0"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                % Utilidad (s/ P. compra USD)
              </label>
              <input
                value={pctUtilidadGlobal}
                onChange={(e) => {
                  const v = e.target.value;
                  setPctUtilidadGlobal(v);
                  setLines((prev) => recalcPreciosLineas(pctFleteGlobal, prev, v));
                }}
                className={inpNum}
                disabled={pending || !tipoCambio}
                inputMode="decimal"
              />
            </div>
          </div>
        </div>

        {/* Tabla — columnas redimensionables (arrastrá el borde derecho del encabezado) */}
        <div className="overflow-x-auto">
          <table
            className="table-fixed border-collapse text-left text-xs"
            style={{ width: tablaAnchoPx, minWidth: tablaAnchoPx }}
          >
            <colgroup>
              {colWidths.map((w, i) => (
                <col key={i} style={{ width: w }} />
              ))}
            </colgroup>
            <thead>
              <tr className="border-b border-white/10 bg-slate-950/80 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {INGRESO_COL_LABELS.map((label, i) => (
                  <th
                    key={i}
                    className={`${cellPad} relative select-none ${
                      i === 6 || i === 10 || i === 11 ? "text-center" : ""
                    }`}
                    title={
                      i === 10
                        ? "% flete global sobre precio de compra USD (ej. 50 → costo = compra × 1,5). Arrastrá el borde derecho para cambiar el ancho."
                        : "Arrastrá el borde derecho de la columna para cambiar el ancho"
                    }
                  >
                    {label ? label : <span className="text-slate-600">·</span>}
                    <span
                      className="absolute right-0 top-0 z-10 h-full w-3 max-w-[12px] cursor-col-resize hover:bg-sky-500/25"
                      style={{ transform: "translateX(50%)" }}
                      onMouseDown={(e) => beginColumnResize(e, i)}
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Redimensionar columna ${label || i + 1}`}
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const resFila = resumenLineas.porKey[line.key];
                const pUsd = parseNumOrNull(line.precioCompraUsd);
                const pBs = pUsd != null && tcVal > 0 ? round2(pUsd * tcVal) : null;
                return (
                  <Fragment key={line.key}>
                    <tr className="hover:bg-white/[0.02]">
                      <td className={cellPad}>
                        <div className="flex flex-col items-center gap-1.5">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded border border-white/10 bg-black/40">
                            {line.imagenPreview ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={line.imagenPreview}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="text-[9px] text-slate-600">—</span>
                            )}
                          </div>
                          {line.productoId ? (
                            <ProductoQrImagenesControls
                              codigo={line.codigoLabel}
                              qrPayload={line.qrPayload}
                              descripcion={line.descripcion}
                              medida={line.medida}
                              repuesto={line.repuesto}
                              imagenesUrls={imagenesUrlsDesdeTexto(line.imagenesText)}
                              size="sm"
                            />
                          ) : null}
                        </div>
                      </td>
                      <td className={cellPad}>
                        {line.productoId ? (
                          <div>
                            <p className="font-mono text-[11px] text-sky-200">{line.codigoLabel}</p>
                            <button
                              type="button"
                              onClick={() =>
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key
                                      ? {
                                          ...emptyLine(),
                                          key: l.key,
                                          cantidad: l.cantidad,
                                        }
                                      : l
                                  )
                                )
                              }
                              className="mt-0.5 text-[10px] text-slate-500 underline hover:text-slate-300"
                            >
                              Cambiar
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <input
                              value={line.busqueda}
                              onChange={(e) => updateLine(line.key, { busqueda: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void buscarProductos(line.key, line.busqueda);
                                }
                              }}
                              className={inp}
                              placeholder="Cód. barra o nombre…"
                              disabled={pending}
                            />
                            <button
                              type="button"
                              onClick={() => buscarProductos(line.key, line.busqueda)}
                              disabled={pending || line.buscando}
                              className="w-full rounded-lg bg-slate-700 py-2 text-xs font-medium text-white hover:bg-slate-600"
                            >
                              {line.buscando ? "…" : "Buscar"}
                            </button>
                            {line.resultados.length > 0 ? (
                              <ul
                                className="mt-2 max-h-[min(60vh,480px)] w-full min-w-[14rem] overflow-y-auto overflow-x-hidden rounded-xl border border-white/15 bg-slate-900/98 py-2 text-sm shadow-2xl ring-1 ring-black/30 backdrop-blur-md"
                                role="listbox"
                              >
                                {line.resultados.map((p) => (
                                  <li key={p.id}>
                                    <button
                                      type="button"
                                      onClick={() => seleccionarProducto(line.key, p)}
                                      className="w-full px-3 py-3 text-left hover:bg-sky-500/15 active:bg-sky-500/25"
                                    >
                                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                        <span className="font-mono text-base font-semibold text-sky-300">
                                          {p.codigo}
                                        </span>
                                        {p.codigo_pieza ? (
                                          <span className="font-mono text-xs text-slate-400">
                                            {p.codigo_pieza}
                                          </span>
                                        ) : null}
                                      </div>
                                      <p className="mt-1 text-sm leading-snug text-slate-100">{p.nombre}</p>
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className={cellPad}>
                        <input
                          value={line.codigoPieza}
                          onChange={(e) => updateLine(line.key, { codigoPieza: e.target.value })}
                          className={inp}
                          disabled={pending || !line.productoId}
                          placeholder=""
                        />
                      </td>
                      <td className={cellPad}>
                        <input
                          value={line.medida}
                          onChange={(e) => updateLine(line.key, { medida: e.target.value })}
                          className={inp}
                          disabled={pending || !line.productoId}
                        />
                      </td>
                      <td className={cellPad}>
                        <textarea
                          value={line.descripcion}
                          onChange={(e) => updateLine(line.key, { descripcion: e.target.value })}
                          rows={2}
                          className={inp}
                          disabled={pending || !line.productoId}
                        />
                      </td>
                      <td className={cellPad}>
                        <input
                          value={line.repuesto}
                          onChange={(e) => updateLine(line.key, { repuesto: e.target.value })}
                          className={inp}
                          disabled={pending || !line.productoId}
                        />
                      </td>
                      <td className={`${cellPad} text-center`}>
                        <input
                          value={line.cantidad}
                          onChange={(e) => updateLine(line.key, { cantidad: e.target.value })}
                          className={`${inpNum} text-center`}
                          disabled={pending || !line.productoId}
                          inputMode="numeric"
                        />
                        <span className="mt-0.5 block text-[9px] text-slate-500">uds.</span>
                      </td>
                      <td className={cellPad}>
                        <input
                          value={line.precioCompraUsd}
                          onChange={(e) => updateLine(line.key, { precioCompraUsd: e.target.value })}
                          className={inpNum}
                          disabled={pending || !line.productoId}
                          inputMode="decimal"
                        />
                        <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                          [{pBs != null ? fmt(pBs, 2) : "—"}] Bs.
                        </p>
                      </td>
                      <td className={cellPad}>
                        <input
                          value={line.precioVentaUsd}
                          onChange={(e) => updateLine(line.key, { precioVentaUsd: e.target.value })}
                          className={inpNum}
                          disabled={pending || !line.productoId}
                        />
                        <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                          ({line.precioVentaUsd || "—"}) $us.
                        </p>
                      </td>
                      <td className={cellPad}>
                        <input
                          value={line.precioVentaBs}
                          onChange={(e) => updateLine(line.key, { precioVentaBs: e.target.value })}
                          className={inpNum}
                          disabled={pending || !line.productoId}
                        />
                        <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                          ({line.precioVentaBs || "—"}) Bs.
                        </p>
                      </td>
                      <td className={`${cellPad} text-center`}>
                        <span className="font-mono text-[11px] text-slate-300">
                          {line.productoId ? resumenLineas.fletePct : "—"}
                        </span>
                        <span className="mt-0.5 block text-[9px] text-slate-500">%</span>
                      </td>
                      <td className={cellPad}>
                        <input
                          value={line.porcentajeUtilidad}
                          onChange={(e) => updateLine(line.key, { porcentajeUtilidad: e.target.value })}
                          className={`${inpNum} text-center`}
                          disabled={pending || !line.productoId}
                        />
                        <span className="mt-0.5 block text-center text-[9px] text-slate-500">%</span>
                      </td>
                      <td className={cellPad}>
                        <input
                          value={line.puntoTope}
                          onChange={(e) => updateLine(line.key, { puntoTope: e.target.value })}
                          className={inpNum}
                          disabled={pending || !line.productoId}
                        />
                        <p className="mt-0.5 font-mono text-[10px] text-slate-500">Bs.</p>
                      </td>
                      <td className={cellPad}>
                        {line.productoId && resFila ? (
                          <>
                            <p className="font-mono text-[12px] text-white">{fmt(resFila.subUsd, 4)}</p>
                            <p className="font-mono text-[10px] text-slate-500">$us.</p>
                            <p className="mt-1 font-mono text-[10px] text-slate-400">
                              {fmt(resFila.subBs, 2)} Bs.
                            </p>
                          </>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className={cellPad}>
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                          disabled={pending || lines.length < 2}
                          className="rounded p-1.5 text-rose-400 hover:bg-rose-500/10 disabled:opacity-30"
                          title="Quitar línea"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/10 bg-slate-950/60 px-4 py-4">
          <button
            type="button"
            onClick={() => setLines((prev) => [...prev, emptyLine()])}
            disabled={pending}
            className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            + Añadir línea
          </button>

          <div className="flex flex-wrap items-end justify-end gap-6">
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Cantidad</p>
              <p className="font-mono text-lg text-white">{resumenLineas.qtyTotal}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Precio total Bs</p>
              <p className="font-mono text-lg text-white">{fmt(resumenLineas.sumSubBs, 2)}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Precio total USD</p>
              <p className="font-mono text-lg text-sky-200">{fmt(resumenLineas.sumSubUsd, 4)}</p>
            </div>
            <button
              type="submit"
              disabled={pending || !tipoCambio}
              className="rounded-lg bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-950/40 hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Procesando…" : "Comprar ítems"}
            </button>
          </div>
        </div>
      </form>

    </div>
  );
}
