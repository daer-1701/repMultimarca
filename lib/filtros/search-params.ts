import { resolveDateRangeFilter, type DateRangeFilterInput } from "@/lib/filtros/rango-fechas";

export function parseSucursalFiltro(raw: string | undefined | null): number | null {
  if (!raw?.trim()) return null;
  const n = Number(raw.trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function buildFilterQueryString(
  entries: Record<string, string | number | null | undefined>
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) {
    if (value == null) continue;
    const s = String(value).trim();
    if (s === "") continue;
    params.set(key, s);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export type AdminListadoFiltroResult = ReturnType<typeof resolveDateRangeFilter> & {
  sucursalParam: string;
  sucursalParsed: number | null;
  apiSucursal: number | null;
  hayParamsFiltro: boolean;
  queryFiltro: string;
};

/**
 * Filtro estándar de listados admin: rango de fechas + sucursal opcional.
 */
export function resolveAdminListadoFiltro(
  sp: DateRangeFilterInput & { sucursal?: string | null },
  opts?: { defaultDias?: number; hoy?: string }
): AdminListadoFiltroResult {
  const date = resolveDateRangeFilter(sp, opts);
  const sucursalParam = sp.sucursal?.trim() || "";
  const sucursalParsed = parseSucursalFiltro(sucursalParam);

  let filtroError = date.filtroError;
  if (!filtroError && sucursalParam && !sucursalParsed) {
    filtroError = "La sucursal elegida no es válida.";
  }

  const apiSucursal = filtroError ? null : sucursalParsed;
  const hayParamsFiltro =
    date.desdeParam !== "" || date.hastaParam !== "" || sucursalParam !== "";

  const queryEntries: Record<string, string | null> = {};
  if (date.useFiltroExplicito && date.fDesde && date.fHasta) {
    queryEntries.desde = date.fDesde;
    queryEntries.hasta = date.fHasta;
  }
  if (apiSucursal != null) queryEntries.sucursal = String(apiSucursal);

  return {
    ...date,
    filtroError,
    sucursalParam,
    sucursalParsed,
    apiSucursal,
    hayParamsFiltro,
    queryFiltro: buildFilterQueryString(queryEntries),
  };
}
