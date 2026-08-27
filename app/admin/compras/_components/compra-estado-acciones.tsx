"use client";

import { Check, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function CompraEstadoAcciones({ compraId }: { compraId: number }) {
  const router = useRouter();
  const [pending, setPending] = useState<"confirmar" | "rechazar" | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function resolver(decision: "confirmar" | "rechazar") {
    if (pending) return;
    const ok = window.confirm(
      decision === "confirmar"
        ? `¿Confirmar la compra #${compraId}? Se cargará el stock.`
        : `¿Rechazar la compra #${compraId}? No se cargará stock.`
    );
    if (!ok) return;

    setPending(decision);
    setErr(null);
    try {
      const res = await fetch("/api/admin/compras/resolver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id: compraId, decision }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErr(json.error ?? "No se pudo actualizar la compra.");
        return;
      }
      router.refresh();
    } catch {
      setErr("Error de red.");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => void resolver("confirmar")}
          disabled={pending != null}
          className="inline-flex items-center justify-center rounded-lg bg-emerald-600 p-2 text-white hover:bg-emerald-500 disabled:opacity-50"
          title="Confirmar compra"
          aria-label="Confirmar compra"
        >
          {pending === "confirmar" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
        </button>
        <button
          type="button"
          onClick={() => void resolver("rechazar")}
          disabled={pending != null}
          className="inline-flex items-center justify-center rounded-lg bg-rose-600 p-2 text-white hover:bg-rose-500 disabled:opacity-50"
          title="Rechazar compra"
          aria-label="Rechazar compra"
        >
          {pending === "rechazar" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <X className="h-4 w-4" />
          )}
        </button>
      </div>
      {err ? <p className="max-w-[12rem] text-right text-[10px] text-rose-300">{err}</p> : null}
    </div>
  );
}
