"use client";

import {
  calcPrecioVentaDesdeUtilidad,
  calcUtilidadDesdePrecioVenta,
  fmtPrecio,
  parseNumOrNull,
  round2,
  round4,
} from "@/lib/precio-utilidad";
import { useMemo, useState } from "react";

type Props = {
  fieldClass: string;
  initialPrecioVentaBs: string;
  initialPrecioVentaUsd: string;
  initialPorcentajeUtilidad: string;
  initialPuntoTope: string;
  /** Última compra confirmada o costo actual (unitario Bs). */
  precioCompraBs: string | null;
  /** Última compra confirmada o costo actual (unitario USD). */
  precioCompraUsd: string | null;
  tipoCambio: number | null;
};

export function ProductoPreciosUtilidadFields({
  fieldClass,
  initialPrecioVentaBs,
  initialPrecioVentaUsd,
  initialPorcentajeUtilidad,
  initialPuntoTope,
  precioCompraBs,
  precioCompraUsd,
  tipoCambio,
}: Props) {
  const tc = tipoCambio != null && tipoCambio > 0 ? tipoCambio : null;

  const initPrecioCompraUsd = useMemo(() => {
    if (precioCompraUsd != null && precioCompraUsd !== "") {
      const n = parseNumOrNull(precioCompraUsd);
      return n != null ? fmtPrecio(n, 4) : precioCompraUsd;
    }
    if (precioCompraBs != null && precioCompraBs !== "" && tc != null) {
      const n = parseNumOrNull(precioCompraBs);
      return n != null ? fmtPrecio(round4(n / tc), 4) : "";
    }
    return "";
  }, [precioCompraUsd, precioCompraBs, tc]);

  const initPrecioCompraBs = useMemo(() => {
    if (precioCompraBs != null && precioCompraBs !== "") {
      const n = parseNumOrNull(precioCompraBs);
      return n != null ? fmtPrecio(n, 2) : precioCompraBs;
    }
    if (precioCompraUsd != null && precioCompraUsd !== "" && tc != null) {
      const n = parseNumOrNull(precioCompraUsd);
      return n != null ? fmtPrecio(round2(n * tc), 2) : "";
    }
    return "";
  }, [precioCompraBs, precioCompraUsd, tc]);

  const [precioCompraUsdState, setPrecioCompraUsdState] = useState(initPrecioCompraUsd);
  const [precioCompraBsState, setPrecioCompraBsState] = useState(initPrecioCompraBs);
  const [precioVentaBs, setPrecioVentaBs] = useState(initialPrecioVentaBs);
  const [precioVentaUsd, setPrecioVentaUsd] = useState(initialPrecioVentaUsd);
  const [porcentajeUtilidad, setPorcentajeUtilidad] = useState(initialPorcentajeUtilidad);
  const [puntoTope, setPuntoTope] = useState(initialPuntoTope);

  function getCostoBsActual(bsStr: string, usdStr: string): number | null {
    const bs = parseNumOrNull(bsStr);
    if (bs != null && bs > 0) return bs;
    const usd = parseNumOrNull(usdStr);
    if (usd != null && usd > 0 && tc != null) return round2(usd * tc);
    return null;
  }

  function onPrecioCompraUsdChange(raw: string) {
    setPrecioCompraUsdState(raw);
    if (raw.trim() === "") {
      setPrecioCompraBsState("");
      return;
    }
    const pUsd = parseNumOrNull(raw);
    if (pUsd == null) return;

    let currentCostoBs: number | null = null;
    if (tc != null) {
      const pBs = round2(pUsd * tc);
      currentCostoBs = pBs;
      setPrecioCompraBsState(fmtPrecio(pBs, 2));
    }

    const u = parseNumOrNull(porcentajeUtilidad);
    if (currentCostoBs != null && currentCostoBs > 0 && u != null && tc != null) {
      const { precioVentaBs: vBs, precioVentaUsd: vUsd } = calcPrecioVentaDesdeUtilidad(currentCostoBs, u, tc);
      setPrecioVentaBs(vBs);
      setPrecioVentaUsd(vUsd);
    } else if (currentCostoBs != null && currentCostoBs > 0) {
      const vBs = parseNumOrNull(precioVentaBs);
      if (vBs != null) {
        setPorcentajeUtilidad(fmtPrecio(calcUtilidadDesdePrecioVenta(currentCostoBs, vBs), 2));
      }
    }
  }

  function onPrecioCompraBsChange(raw: string) {
    setPrecioCompraBsState(raw);
    if (raw.trim() === "") {
      setPrecioCompraUsdState("");
      return;
    }
    const pBs = parseNumOrNull(raw);
    if (pBs == null) return;

    if (tc != null) {
      const pUsd = round4(pBs / tc);
      setPrecioCompraUsdState(fmtPrecio(pUsd, 4));
    }

    const u = parseNumOrNull(porcentajeUtilidad);
    if (pBs > 0 && u != null && tc != null) {
      const { precioVentaBs: vBs, precioVentaUsd: vUsd } = calcPrecioVentaDesdeUtilidad(pBs, u, tc);
      setPrecioVentaBs(vBs);
      setPrecioVentaUsd(vUsd);
    } else if (pBs > 0) {
      const vBs = parseNumOrNull(precioVentaBs);
      if (vBs != null) {
        setPorcentajeUtilidad(fmtPrecio(calcUtilidadDesdePrecioVenta(pBs, vBs), 2));
      }
    }
  }

  function onUtilidadChange(raw: string) {
    setPorcentajeUtilidad(raw);
    const u = parseNumOrNull(raw);
    const costoBs = getCostoBsActual(precioCompraBsState, precioCompraUsdState);
    if (costoBs == null || costoBs <= 0 || u == null || tc == null) return;
    const { precioVentaBs: vBs, precioVentaUsd: vUsd } = calcPrecioVentaDesdeUtilidad(costoBs, u, tc);
    setPrecioVentaBs(vBs);
    setPrecioVentaUsd(vUsd);
  }

  function onPrecioVentaBsChange(raw: string) {
    setPrecioVentaBs(raw);
    const vBs = parseNumOrNull(raw);
    if (vBs == null || tc == null) return;
    setPrecioVentaUsd(fmtPrecio(round4(vBs / tc), 4));
    const costoBs = getCostoBsActual(precioCompraBsState, precioCompraUsdState);
    if (costoBs != null && costoBs > 0) {
      setPorcentajeUtilidad(fmtPrecio(calcUtilidadDesdePrecioVenta(costoBs, vBs), 2));
    }
  }

  function onPrecioVentaUsdChange(raw: string) {
    setPrecioVentaUsd(raw);
    const vUsd = parseNumOrNull(raw);
    if (vUsd == null || tc == null) return;
    const vBs = round2(vUsd * tc);
    setPrecioVentaBs(fmtPrecio(vBs, 2));
    const costoBs = getCostoBsActual(precioCompraBsState, precioCompraUsdState);
    if (costoBs != null && costoBs > 0) {
      setPorcentajeUtilidad(fmtPrecio(calcUtilidadDesdePrecioVenta(costoBs, vBs), 2));
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-white/10 bg-slate-950/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Precios, Costos y Utilidad
        </span>
        {tc != null ? (
          <span className="text-xs text-slate-400">
            TC: <strong className="text-slate-200">{fmtPrecio(tc, 2)} Bs/USD</strong>
          </span>
        ) : (
          <span className="text-xs text-amber-300/90">Sin tipo de cambio registrado</span>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="precio_compra_unitario_usd"
            className="text-xs font-medium uppercase tracking-wider text-sky-400"
          >
            Precio compra USD
          </label>
          <input
            id="precio_compra_unitario_usd"
            name="precio_compra_unitario_usd"
            value={precioCompraUsdState}
            onChange={(e) => onPrecioCompraUsdChange(e.target.value)}
            className={fieldClass}
            placeholder="0.0000"
            autoComplete="off"
          />
        </div>
        <div>
          <label
            htmlFor="precio_compra_unitario_bs"
            className="text-xs font-medium uppercase tracking-wider text-sky-400"
          >
            Precio compra Bs
          </label>
          <input
            id="precio_compra_unitario_bs"
            name="precio_compra_unitario_bs"
            value={precioCompraBsState}
            onChange={(e) => onPrecioCompraBsChange(e.target.value)}
            className={fieldClass}
            placeholder="0.00"
            autoComplete="off"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="porcentaje_utilidad"
            className="text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            % Utilidad
          </label>
          <input
            id="porcentaje_utilidad"
            name="porcentaje_utilidad"
            value={porcentajeUtilidad}
            onChange={(e) => onUtilidadChange(e.target.value)}
            className={fieldClass}
            placeholder="ej. 30"
            autoComplete="off"
          />
        </div>
        <div>
          <label
            htmlFor="punto_tope"
            className="text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            Punto tope (Bs)
          </label>
          <input
            id="punto_tope"
            name="punto_tope"
            value={puntoTope}
            onChange={(e) => setPuntoTope(e.target.value)}
            className={fieldClass}
            placeholder="ej. 50.00"
            autoComplete="off"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="precio_venta_lista_bs"
            className="text-xs font-medium uppercase tracking-wider text-emerald-400"
          >
            Precio lista Bs
          </label>
          <input
            id="precio_venta_lista_bs"
            name="precio_venta_lista_bs"
            value={precioVentaBs}
            onChange={(e) => onPrecioVentaBsChange(e.target.value)}
            className={fieldClass}
            placeholder="0.00"
            autoComplete="off"
          />
        </div>
        <div>
          <label
            htmlFor="precio_venta_lista_usd"
            className="text-xs font-medium uppercase tracking-wider text-emerald-400"
          >
            Precio lista USD
          </label>
          <input
            id="precio_venta_lista_usd"
            name="precio_venta_lista_usd"
            value={precioVentaUsd}
            onChange={(e) => onPrecioVentaUsdChange(e.target.value)}
            className={fieldClass}
            placeholder="0.0000"
            autoComplete="off"
          />
        </div>
      </div>
    </div>
  );
}
