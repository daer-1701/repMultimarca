"use client";

import { VentaDetalleProductosTabla } from "@/app/vendedor/_components/venta-detalle-productos-tabla";
import { formatDateTimeMysqlBolivia, formatoMostrarFechaHoraBo } from "@/lib/fecha-bolivia";
import type { VentaDetalleProductoRow } from "@/lib/data/ventas-vendedor";
import { openNotaEntregaPrint } from "@/lib/reportes/nota-entrega-html";
import { openNotaVentaPrint } from "@/lib/reportes/nota-venta-html";
import { CheckCircle2, Loader2, Printer, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

type VentaPendiente = {
  id: number;
  fecha: string;
  totalBs: number;
  tipoPago?: string;
  clienteNombre: string | null;
  clienteNit: string | null;
  vendedorNombre: string;
  cajeroAsignadoNombre: string | null;
  cantidadItems: number;
};

type VentaDetalle = {
  id: number;
  fecha: string;
  totalBs: number;
  tipoPago?: string;
  clienteNombre: string | null;
  clienteNit: string | null;
  vendedorNombre: string;
  lineas: VentaDetalleProductoRow[];
};

function labelPago(tipo: "efectivo" | "qr" | "tarjeta"): string {
  if (tipo === "efectivo") return "Efectivo";
  if (tipo === "qr") return "QR";
  return "Tarjeta";
}

function imprimirNotaVentaContado(input: {
  detalle: VentaDetalle;
  tipoPago: "efectivo" | "qr" | "tarjeta";
  sucursalNombre: string;
  cajeroUsername: string;
}): { ok: true } | { ok: false; message: string } {
  return openNotaVentaPrint({
    ventaId: input.detalle.id,
    sucursalNombre: input.sucursalNombre,
    fecha: input.detalle.fecha,
    clienteNombre: input.detalle.clienteNombre,
    clienteNit: input.detalle.clienteNit,
    vendedorNombre: input.detalle.vendedorNombre,
    cajeroUsername: input.cajeroUsername,
    tipoPagoLabel: labelPago(input.tipoPago),
    totalBs: input.detalle.totalBs,
    lineas: input.detalle.lineas.map((ln) => ({
      codigo: ln.codigo,
      nombre: ln.nombre,
      medida: ln.medida,
      cantidad: ln.cantidad,
      precioUnitarioBs: ln.precioUnitarioBs,
      totalLineaBs: ln.totalLineaBs,
    })),
  });
}

export function CobrosVendedorPanel({
  sucursalNombre,
  cajeroUsername,
}: {
  sucursalNombre: string;
  cajeroUsername: string;
}) {
  const [filtrarPorDia, setFiltrarPorDia] = useState(false);
  const [fechaDia, setFechaDia] = useState(() => formatDateTimeMysqlBolivia(new Date()).slice(0, 10));
  const [rows, setRows] = useState<VentaPendiente[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detalleId, setDetalleId] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<VentaDetalle | null>(null);
  const [detalleLoading, setDetalleLoading] = useState(false);
  const [tipoPago, setTipoPago] = useState<"efectivo" | "qr" | "tarjeta">("efectivo");
  const [cobrando, setCobrando] = useState(false);
  const [entregando, setEntregando] = useState(false);
  const [observacionCredito, setObservacionCredito] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [ultimaNotaVentaId, setUltimaNotaVentaId] = useState<number | null>(null);
  const [reimprimiendo, setReimprimiendo] = useState(false);
  const [imprimirTicketContado, setImprimirTicketContado] = useState(false);
  const [ultimaVentaContado, setUltimaVentaContado] = useState<{
    detalle: VentaDetalle;
    tipoPago: "efectivo" | "qr" | "tarjeta";
  } | null>(null);

  const esCreditoPendiente = detalle?.tipoPago === "credito";

  async function reimprimirNotaEntrega(ventaId: number) {
    setReimprimiendo(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/cajero/creditos/nota-entrega?ventaId=${ventaId}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        nota?: Parameters<typeof openNotaEntregaPrint>[0];
        error?: string;
      };
      if (!res.ok || !data.nota) {
        setMsg({ type: "err", text: data.error ?? "No se pudo reimprimir la nota." });
        return;
      }
      const pr = openNotaEntregaPrint(data.nota, { copias: 2 });
      if (!pr.ok) {
        setMsg({ type: "err", text: pr.message });
        return;
      }
      setMsg({
        type: "ok",
        text: `Reimprimiendo Nota de entrega #${ventaId} (2 copias).`,
      });
    } catch {
      setMsg({ type: "err", text: "Error de red al reimprimir." });
    } finally {
      setReimprimiendo(false);
    }
  }

  const cargarLista = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent === true;
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const q = new URLSearchParams();
      if (filtrarPorDia) {
        q.set("filtrar", "1");
        q.set("desde", fechaDia);
        q.set("hasta", fechaDia);
      }
      const res = await fetch(`/api/cajero/ventas-pendientes?${q.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as { rows?: VentaPendiente[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? "No se pudo cargar la lista.");
        if (!silent) setRows([]);
        return;
      }
      setRows(Array.isArray(data.rows) ? data.rows : []);
    } catch {
      setError("Error de red.");
      if (!silent) setRows([]);
    } finally {
      if (silent) {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }, [filtrarPorDia, fechaDia]);

  useEffect(() => {
    void cargarLista();
  }, [cargarLista]);

  /** Actualización automática para ver envíos del vendedor sin recargar la página. */
  useEffect(() => {
    if (detalleId != null) return;
    const pollMs = 3000;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void cargarLista({ silent: true });
      }
    }, pollMs);
    return () => window.clearInterval(id);
  }, [cargarLista, detalleId]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void cargarLista({ silent: true });
      }
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [cargarLista]);

  const abrirDetalle = useCallback(async (ventaId: number) => {
    setDetalleId(ventaId);
    setDetalle(null);
    setDetalleLoading(true);
    setMsg(null);
    setTipoPago("efectivo");
    try {
      const res = await fetch(`/api/cajero/ventas-pendientes?ventaId=${ventaId}`, { cache: "no-store" });
      const data = (await res.json()) as { detalle?: VentaDetalle; error?: string };
      if (!res.ok || !data.detalle) {
        setMsg({ type: "err", text: data.error ?? "No se pudo cargar el detalle." });
        setDetalleId(null);
        return;
      }
      setDetalle(data.detalle);
    } catch {
      setMsg({ type: "err", text: "Error de red al cargar detalle." });
      setDetalleId(null);
    } finally {
      setDetalleLoading(false);
    }
  }, []);

  async function confirmarEntregaCredito() {
    if (!detalle) return;
    setEntregando(true);
    setMsg(null);
    try {
      const res = await fetch("/api/cajero/ventas-pendientes/entregar-credito", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ventaId: detalle.id,
          observacion: observacionCredito.trim() || null,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        nota?: Parameters<typeof openNotaEntregaPrint>[0] | null;
        warning?: string | null;
      };
      if (!res.ok) {
        setMsg({ type: "err", text: data.error ?? "No se pudo registrar la entrega." });
        return;
      }
      let printOk = true;
      let printMsg: string | null = null;
      if (data.nota) {
        const pr = openNotaEntregaPrint(data.nota, { copias: 2 });
        if (!pr.ok) {
          printOk = false;
          printMsg = pr.message;
        }
      } else if (data.warning) {
        printOk = false;
        printMsg = data.warning;
      }
      setUltimaNotaVentaId(detalle.id);
      setUltimaVentaContado(null);
      if (!printOk) {
        setMsg({
          type: "err",
          text: `Venta #${detalle.id} entregada a crédito, pero falló la impresión: ${printMsg ?? "error"}. Usá Reimprimir.`,
        });
      } else {
        setMsg({
          type: "ok",
          text: `Venta #${detalle.id} entregada a crédito. Se imprimieron 2 copias (local + cliente).`,
        });
      }
      setDetalleId(null);
      setDetalle(null);
      setObservacionCredito("");
      void cargarLista();
    } catch {
      setMsg({ type: "err", text: "Error de red al entregar." });
    } finally {
      setEntregando(false);
    }
  }

  async function confirmarCobro() {
    if (!detalle || esCreditoPendiente) return;
    setCobrando(true);
    setMsg(null);
    try {
      const res = await fetch("/api/cajero/ventas-pendientes/cobrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ventaId: detalle.id, tipoPago }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMsg({ type: "err", text: data.error ?? "No se pudo registrar el cobro." });
        return;
      }
      const snapshot = detalle;
      const pago = tipoPago;
      let printFailed: string | null = null;
      if (imprimirTicketContado) {
        const pr = imprimirNotaVentaContado({
          detalle: snapshot,
          tipoPago: pago,
          sucursalNombre,
          cajeroUsername,
        });
        if (!pr.ok) printFailed = pr.message;
      }
      setUltimaVentaContado({ detalle: snapshot, tipoPago: pago });
      setUltimaNotaVentaId(null);
      if (printFailed) {
        setMsg({
          type: "err",
          text: `Venta #${snapshot.id} cobrada (${labelPago(pago)}), pero falló la impresión: ${printFailed}. Usá Reimprimir.`,
        });
      } else {
        setMsg({
          type: "ok",
          text: imprimirTicketContado
            ? `Venta #${snapshot.id} cobrada (${labelPago(pago)}).`
            : `Venta #${snapshot.id} cobrada (${labelPago(pago)}). Podés imprimir el ticket si lo necesitás.`,
        });
      }
      setDetalleId(null);
      setDetalle(null);
      setImprimirTicketContado(false);
      void cargarLista();
    } catch {
      setMsg({ type: "err", text: "Error de red al cobrar." });
    } finally {
      setCobrando(false);
    }
  }

  const totalPendiente = useMemo(
    () => rows.reduce((s, r) => s + r.totalBs, 0),
    [rows]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between">
        <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-slate-950/40 p-4 sm:flex-row sm:flex-wrap sm:items-end">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={filtrarPorDia}
              onChange={(e) => setFiltrarPorDia(e.target.checked)}
              className="rounded border-white/20 bg-slate-900 text-emerald-500"
            />
            Solo ventas de un día
          </label>
          {filtrarPorDia ? (
            <div>
              <label htmlFor="cobros-fecha-dia" className="block text-[10px] font-semibold uppercase text-slate-500">
                Fecha
              </label>
              <input
                id="cobros-fecha-dia"
                type="date"
                value={fechaDia}
                onChange={(e) => setFechaDia(e.target.value)}
                className="mt-1 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
          ) : (
            <p className="text-xs text-slate-500">Mostrando todas las ventas pendientes de cobro en tu sucursal.</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void cargarLista()}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading || refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Actualizando…" : "Actualizar"}
        </button>
      </div>

      {msg ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            msg.type === "ok"
              ? "border-emerald-500/35 bg-emerald-950/30 text-emerald-100"
              : "border-rose-500/35 bg-rose-950/30 text-rose-100"
          }`}
          role="status"
        >
          <p>{msg.text}</p>
          {msg.type === "ok" && ultimaNotaVentaId != null ? (
            <button
              type="button"
              disabled={reimprimiendo}
              onClick={() => void reimprimirNotaEntrega(ultimaNotaVentaId)}
              className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-50 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              {reimprimiendo ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Printer className="h-3.5 w-3.5" />
              )}
              Reimprimir nota de entrega #{ultimaNotaVentaId} (2 copias)
            </button>
          ) : null}
          {msg.type === "ok" && ultimaVentaContado != null ? (
            <button
              type="button"
              onClick={() => {
                const pr = imprimirNotaVentaContado({
                  detalle: ultimaVentaContado.detalle,
                  tipoPago: ultimaVentaContado.tipoPago,
                  sucursalNombre,
                  cajeroUsername,
                });
                if (!pr.ok) setMsg({ type: "err", text: pr.message });
              }}
              className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-50 hover:bg-emerald-500/25"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir ticket venta #{ultimaVentaContado.detalle.id}
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-sm text-rose-100" role="alert">
          {error}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-white/10">
        <p className="border-b border-white/10 bg-black/20 px-4 py-2 text-xs text-slate-500">
          {loading ? (
            "Cargando…"
          ) : (
            <>
              {refreshing ? (
                <span className="mr-2 inline-flex items-center gap-1 text-emerald-400/90">
                  <RefreshCw className="h-3 w-3 animate-spin" aria-hidden />
                  Actualizando
                </span>
              ) : null}
              {rows.length} venta{rows.length === 1 ? "" : "s"} pendiente{rows.length === 1 ? "" : "s"}
              {filtrarPorDia ? (
                <>
                  {" "}
                  del <span className="font-mono text-slate-300">{fechaDia}</span>
                </>
              ) : (
                " en tu sucursal"
              )}
              {rows.length > 0 ? (
                <span className="ml-2 font-mono text-emerald-200/90">· {totalPendiente.toFixed(2)} Bs</span>
              ) : null}
            </>
          )}
        </p>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
            <span className="text-sm">Cargando ventas…</span>
          </div>
        ) : rows.length === 0 ? (
          <p className="px-4 py-8 text-sm text-slate-500">
            {filtrarPorDia
              ? "No hay ventas pendientes de cobro para este día."
              : "No hay ventas pendientes de cobro en tu sucursal."}
          </p>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-white/10 bg-black/25 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Hora</th>
                <th className="px-4 py-3 font-medium">Vendedor</th>
                <th className="px-4 py-3 font-medium">Cajero</th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium text-right">Ítems</th>
                <th className="px-4 py-3 font-medium text-right">Total Bs</th>
                <th className="px-4 py-3 font-medium text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((r) => (
                <tr key={r.id} className="text-slate-300">
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {new Date(r.fecha.replace(" ", "T") + "-04:00").toLocaleString("es-BO", formatoMostrarFechaHoraBo)}
                  </td>
                  <td className="px-4 py-3">{r.vendedorNombre}</td>
                  <td className="px-4 py-3 text-slate-400">{r.cajeroAsignadoNombre ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-400">
                    {r.clienteNombre ?? "—"}
                    {r.clienteNit ? (
                      <span className="mt-0.5 block font-mono text-[11px] text-slate-500">NIT {r.clienteNit}</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.cantidadItems}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-200">
                    {r.totalBs.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.tipoPago === "credito" ? (
                      <span className="mr-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-200">
                        Crédito
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void abrirDetalle(r.id)}
                      className={`inline-flex rounded-lg px-3 py-1.5 text-xs font-medium ring-1 ${
                        r.tipoPago === "credito"
                          ? "bg-amber-500/15 text-amber-100 ring-amber-500/30 hover:bg-amber-500/25"
                          : "bg-emerald-500/15 text-emerald-100 ring-emerald-500/30 hover:bg-emerald-500/25"
                      }`}
                    >
                      {r.tipoPago === "credito" ? "Entregar" : "Cobrar"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {detalleId != null ? (
        <div
          className="fixed inset-0 z-[120] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cobro-venta-titulo"
        >
          <div className="flex max-h-[min(94vh,880px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-emerald-500/30 bg-slate-950 shadow-2xl shadow-black/50">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-emerald-950/20 px-5 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0">
                <h2 id="cobro-venta-titulo" className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  {esCreditoPendiente ? `Entregar crédito #${detalleId}` : `Cobrar venta #${detalleId}`}
                </h2>
                {detalle ? (
                  <div className="mt-2 space-y-1 text-sm text-slate-300 sm:text-base">
                    <p>
                      <span className="text-slate-500">Vendedor:</span> {detalle.vendedorNombre}
                    </p>
                    {detalle.clienteNombre ? (
                      <p>
                        <span className="text-slate-500">Cliente:</span> {detalle.clienteNombre}
                        {detalle.clienteNit ? (
                          <span className="ml-2 font-mono text-sm text-slate-400">NIT {detalle.clienteNit}</span>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                className="shrink-0 rounded-xl p-2.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
                aria-label="Cerrar"
                onClick={() => {
                  setDetalleId(null);
                  setDetalle(null);
                }}
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
              {detalleLoading || !detalle ? (
                <div className="flex items-center justify-center gap-3 py-20 text-slate-500">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                  <span className="text-base">Cargando detalle…</span>
                </div>
              ) : (
                <>
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Productos ({detalle.lineas.length})
                  </p>
                  <VentaDetalleProductosTabla lineas={detalle.lineas} />

                  <div className="mt-4 rounded-xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/50 to-slate-950/50 px-5 py-4 sm:px-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                      {esCreditoPendiente ? "Total del crédito (un solo pago en caja después)" : "Total a cobrar"}
                    </p>
                    <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-emerald-50 sm:text-4xl">
                      {detalle.totalBs.toFixed(2)}{" "}
                      <span className="text-lg font-normal text-slate-400 sm:text-xl">Bs</span>
                    </p>
                  </div>
                </>
              )}
            </div>

            {detalle ? (
              <div className="flex flex-col gap-4 border-t border-white/10 bg-slate-900/40 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                {esCreditoPendiente ? (
                  <>
                    <div className="min-w-0 flex-1">
                      <label htmlFor="obs-credito" className="text-xs font-semibold uppercase text-slate-500">
                        Observación (nota de entrega)
                      </label>
                      <input
                        id="obs-credito"
                        value={observacionCredito}
                        onChange={(e) => setObservacionCredito(e.target.value)}
                        placeholder="Ej. nombre de quien recibe"
                        className="mt-1 w-full max-w-md rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white"
                      />
                      <p className="mt-2 text-xs text-amber-200/80">
                        Al confirmar se imprimen 2 copias de la Nota de entrega (local + cliente). El cliente
                        tiene 1 mes para pagar en Créditos.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={entregando}
                      onClick={() => void confirmarEntregaCredito()}
                      className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-6 py-3.5 text-base font-semibold text-slate-950 shadow-lg transition hover:bg-amber-400 disabled:opacity-50 sm:w-auto sm:min-w-[220px]"
                    >
                      {entregando ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
                      Entregar e imprimir ×2
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex min-w-0 flex-1 flex-col gap-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                        <label
                          htmlFor="cobro-tipo-pago"
                          className="text-sm font-semibold uppercase tracking-wide text-slate-400"
                        >
                          Forma de pago
                        </label>
                        <select
                          id="cobro-tipo-pago"
                          className="min-w-[11rem] rounded-xl border border-white/15 bg-slate-900 px-4 py-3 text-base text-white outline-none focus:border-emerald-500/40"
                          value={tipoPago}
                          onChange={(e) => setTipoPago(e.target.value as typeof tipoPago)}
                        >
                          <option value="efectivo">Efectivo</option>
                          <option value="qr">QR</option>
                          <option value="tarjeta">Tarjeta</option>
                        </select>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-300">
                        <input
                          type="checkbox"
                          checked={imprimirTicketContado}
                          onChange={(e) => setImprimirTicketContado(e.target.checked)}
                          className="rounded border-white/20 bg-slate-900 text-emerald-500"
                        />
                        Imprimir ticket al confirmar (opcional)
                      </label>
                    </div>
                    <button
                      type="button"
                      disabled={cobrando}
                      onClick={() => void confirmarCobro()}
                      className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-emerald-500 px-6 py-3.5 text-base font-semibold text-slate-950 shadow-lg shadow-emerald-900/30 transition hover:bg-emerald-400 disabled:opacity-50 sm:w-auto sm:min-w-[220px]"
                    >
                      {cobrando ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
                      Confirmar cobro
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
