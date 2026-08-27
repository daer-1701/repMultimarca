/**
 * Descripción corta para tickets/notas/etiquetas impresas.
 *
 * Formato típico del catálogo:
 *   "PISTON TOY.3S-FE/RAV4/CALDINA 86MM 1.5x1.5x4 22PAS.TIPO TOMI-ALTO ok*"
 *   → "PISTON TOY.3S-FE/RAV4/CALDINA"
 *
 * Corta al llegar a:
 * - medidas en mm (86MM, 91.1MM, o pegadas: 6CIL.108MM)
 * - cadenas de dimensiones (1.5x1.5x4, 14x16x22, 6x10x50) — no 4x4 / 4X2 (tracción)
 * - espec. de anillos PAS (22PAS…)
 * - rangos de año (05-, 89-94, 02-15, 95/11-02/11)
 * Y limpia colas de ruido (ok*, 0k*, XXX NO PEDIR…).
 *
 * No toca fracciones tipo 5/8 ni 13/16.
 */
export function descripcionCortaParaImpresion(raw: string): string {
  const original = raw.replace(/\s+/g, " ").trim();
  if (!original) return original;

  let s = original
    // ok* / 0k* y todo lo que venga después
    .replace(/\s+(?:ok\*|0k\*+).*$/gi, "")
    .replace(/\s+XXX(?:X|\s+NO\s+PEDIR)*.*$/gi, "")
    .replace(/\s+\*{2,}.*$/g, "")
    .trim();

  const cutIndexes: number[] = [];

  // " 86MM" / " 91.1MM"
  for (const m of s.matchAll(/(?:^|\s)(?=\d+(?:[.,]\d+)?MM\b)/gi)) {
    if (m.index != null) cutIndexes.push(m.index);
  }
  // MM pegado tras letra o punto: "6CIL.108MM", "CIL108MM"
  for (const m of s.matchAll(/(?<=[A-Za-z.])(?=\d+(?:[.,]\d+)?MM\b)/gi)) {
    if (m.index != null) cutIndexes.push(m.index);
  }
  // Dimensiones: " 1.5x1.5x4", " 14x16x22", " (6x10x40)" — excluye tracción 4x4 / 2x4 / 4x2
  for (const m of s.matchAll(/(?:^|[\s(])(?=\d+(?:[.,]\d+)?(?:x\d+(?:[.,]\d+)?){1,3}\b)/gi)) {
    if (m.index == null) continue;
    const rest = s.slice(m.index).trimStart();
    if (/^[124]x[124]\b/i.test(rest)) continue; // 4x4, 2x4, 4x2, 4X4…
    cutIndexes.push(m.index);
  }
  // " 22PAS" / " 22PAS.TIPO…"
  for (const m of s.matchAll(/(?:^|\s)(?=\d+PAS\b)/gi)) {
    if (m.index != null) cutIndexes.push(m.index);
  }
  // Años / rangos: " 05-", " 89-94", " 02-15", " 95/11-02/11"
  for (const m of s.matchAll(/(?:^|\s)(?=\d{2}(?:\/\d{2})?-\d{2}(?:\/\d{2})?(?:\s|$))/g)) {
    if (m.index != null) cutIndexes.push(m.index);
  }
  for (const m of s.matchAll(/(?:^|\s)(?=\d{2}-\s*$)/g)) {
    if (m.index != null) cutIndexes.push(m.index);
  }

  if (cutIndexes.length > 0) {
    const cutAt = Math.min(...cutIndexes);
    s = s.slice(0, cutAt).trim();
  }

  s = s
    .replace(/\s+(?:ok\*|0k\*+|NEW-?)\s*$/gi, "")
    .replace(/\s+\d{2}(?:\/\d{2})?(?:-\d{2}(?:\/\d{2})?)+\s*$/g, "")
    .replace(/\s+\d{2}-\s*$/g, "")
    .replace(/\s+\d{2}\s*$/g, "") // "COROLLA 05" residual
    .replace(/[\s./\-]+$/g, "")
    .trim();

  // Si quedó demasiado corto, no arriesgar: devolver normalizado original
  if (s.length < 6) {
    return original;
  }

  // Ej. "RETEN TOY. 19X32X8" → mejor dejar marca + medida compacta del original
  // si tras el corte solo quedan 1–2 tokens muy cortos y se eliminó casi todo.
  const tokensBefore = original.split(" ").length;
  const tokensAfter = s.split(" ").length;
  if (tokensAfter <= 2 && s.length < 12 && tokensBefore >= 3 && original.length - s.length > 8) {
    return original;
  }

  return s;
}

/** Primeros `n` caracteres de la descripción (cuenta espacios). Default 20. */
export function descripcionPrimerosNParaImpresion(raw: string, n = 20): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, Math.max(0, n));
}
