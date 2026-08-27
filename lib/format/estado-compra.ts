export function labelEstadoCompra(estado: string): string {
  if (estado === "confirmada") return "Confirmada";
  if (estado === "pendiente") return "Pendiente";
  if (estado === "rechazada") return "Rechazada";
  return estado || "—";
}

export function badgeEstadoCompraClass(estado: string): string {
  if (estado === "confirmada") return "bg-emerald-500/20 text-emerald-200";
  if (estado === "pendiente") return "bg-amber-500/20 text-amber-200";
  if (estado === "rechazada") return "bg-rose-500/20 text-rose-200";
  return "bg-slate-500/20 text-slate-300";
}
