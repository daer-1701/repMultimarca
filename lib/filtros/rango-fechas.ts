import { formatDateTimeMysqlBolivia, parseIsoDateOnly, restarDiasIso } from "@/lib/fecha-bolivia";

export type DateRangeFilterInput = {
  desde?: string | null;
  hasta?: string | null;
};

export type DateRangeFilterResult = {
  desdeParam: string;
  hastaParam: string;
  desdeParsed: string | null;
  hastaParsed: string | null;
  fDesde: string | null;
  fHasta: string | null;
  filtroError: string | null;
  useFiltroExplicito: boolean;
  useFiltro: boolean;
  apiDesde: string;
  apiHasta: string;
};

/**
 * Normaliza filtros `desde`/`hasta` de query params para listados por rango.
 * Si no hay filtro explícito válido, usa los últimos N días (default 30).
 */
export function resolveDateRangeFilter(
  input: DateRangeFilterInput,
  opts?: { defaultDias?: number; hoy?: string }
): DateRangeFilterResult {
  const defaultDias = opts?.defaultDias ?? 29;
  const hoy = opts?.hoy ?? formatDateTimeMysqlBolivia(new Date()).slice(0, 10);

  const desdeParam = input.desde?.trim() || "";
  const hastaParam = input.hasta?.trim() || "";
  const desdeParsed = desdeParam ? parseIsoDateOnly(desdeParam) : null;
  const hastaParsed = hastaParam ? parseIsoDateOnly(hastaParam) : null;

  let filtroError: string | null = null;
  if (desdeParam && !desdeParsed) {
    filtroError = "La fecha «Desde» no es válida.";
  } else if (hastaParam && !hastaParsed) {
    filtroError = "La fecha «Hasta» no es válida.";
  }

  let fDesde = desdeParsed;
  let fHasta = hastaParsed;
  if (fDesde && !fHasta) fHasta = fDesde;
  if (!fDesde && fHasta) fDesde = fHasta;
  if (fDesde && fHasta && fDesde > fHasta) {
    const t = fDesde;
    fDesde = fHasta;
    fHasta = t;
  }

  const useFiltroExplicito = Boolean(desdeParam || hastaParam);
  const useFiltro = Boolean(fDesde && fHasta && !filtroError);
  const apiDesde = useFiltro ? fDesde! : restarDiasIso(hoy, defaultDias);
  const apiHasta = useFiltro ? fHasta! : hoy;

  return {
    desdeParam,
    hastaParam,
    desdeParsed,
    hastaParsed,
    fDesde,
    fHasta,
    filtroError,
    useFiltroExplicito,
    useFiltro,
    apiDesde,
    apiHasta,
  };
}
