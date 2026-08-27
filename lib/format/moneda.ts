/** Formatea montos en bolivianos con 2 decimales. */
export function fmtBs(n: number): string {
  return (Math.round(Number(n) * 100) / 100).toFixed(2);
}

/** Monto en Bs sin decimales (totales redondeados en reportes). */
export function fmtBsEntero(n: number): string {
  return Math.round(Number(n)).toLocaleString("es-BO");
}
