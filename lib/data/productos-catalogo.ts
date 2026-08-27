import "server-only";

import { CATALOGO_FILAS_DEFAULT, CATALOGO_FILAS_MAX } from "@/lib/catalogo-productos-constants";
import { pool } from "@/lib/db";
import { ensureProductosProveedorIdColumn } from "@/lib/data/productos";
import {
  condicionCodigoQrExacta,
  normalizarCodigoPiezaProducto,
  sqlDescripcionMostrar,
} from "@/lib/data/producto-codigo-busqueda-exacta";
import { sqlInt, sqlOffset } from "@/lib/data/sql-utils";
import type { RowDataPacket } from "mysql2";

export { CATALOGO_FILAS_DEFAULT, CATALOGO_FILAS_MAX } from "@/lib/catalogo-productos-constants";

export type CatalogoFiltrosInput = {
  /** Búsqueda amplia: texto unido del producto + tokens flexibles (ver `addFlexibleBusquedaAmplia`). */
  q: string;
  codigo: string;
  codigo_pieza: string;
  especificacion: string;
  medida: string;
  descripcion: string;
  repuesto: string;
  /** vacío = cualquiera; cero = sin stock; positivo = con stock total > 0 */
  stock: "" | "cero" | "positivo";
  /** Solo productos con stock &gt; 0 en esta sucursal */
  sucursalStockId: number | null;
  estado: "" | "activo" | "inactivo";
  /** Filas por carga (ver `CATALOGO_FILAS_DEFAULT` en `lib/catalogo-productos-constants.ts`). */
  pageSize: number;
  /** OFFSET SQL para paginar el mismo criterio. */
  pageOffset: number;
};

function parseImagenesGroupConcat(raw: string | null | undefined): string[] {
  if (raw == null || raw === "") return [];
  /* GROUP_CONCAT usa SEPARATOR con tab (literal); MySQL no admite SEPARATOR CHAR(31) en varias versiones. */
  return raw
    .split("\t")
    .map((u) => u.trim())
    .filter(Boolean);
}

export type ProductoCatalogoRow = {
  id: number;
  codigo: string;
  /** Texto que codifica el QR (etiqueta). */
  qr_payload: string;
  /** URLs en orden de `producto_imagenes`. */
  imagenes_urls: string[];
  codigo_pieza: string | null;
  especificacion: string | null;
  descripcion: string | null;
  repuesto: string | null;
  procedencia: string | null;
  medida: string | null;
  nombre: string;
  unidad: string | null;
  marca_auto: string | null;
  /** Proveedor de la última compra confirmada del producto. */
  proveedor_nombre: string | null;
  precio_venta_lista_bs: string | null;
  precio_venta_lista_usd: string | null;
  /** Última línea de compra confirmada (unitario). */
  precio_compra_unitario_bs: string | null;
  precio_compra_unitario_usd: string | null;
  punto_tope: string | null;
  estado: string;
  stock_total: number;
};

export type InventarioStockCell = {
  producto_id: number;
  sucursal_id: number;
  stock: number;
};

/** Parte el texto en tokens (espacios, comas, punto y coma, guiones); sin comodines SQL. */
function searchTokens(raw: string, maxTokens = 14): string[] {
  return raw
    .trim()
    .slice(0, 400)
    .split(/[\s,;-]+/)
    .map((t) => t.replace(/%/g, "").trim())
    .filter((t) => t.length > 0)
    .map((t) => t.slice(0, 80))
    .slice(0, maxTokens);
}

/**
 * Tokens para «Buscar (todo)» / `q`: no parte por guiones ni slash, para no trocear códigos OEM/QR;
 * más separadores suaves y más tokens permitidos que `searchTokens`.
 */
function searchTokensAmplia(raw: string, maxTokens = 22): string[] {
  return raw
    .trim()
    .slice(0, 520)
    .split(/[\s,;:]+/)
    .map((t) => t.replace(/%/g, "").replace(/[\u200B-\u200D\uFEFF]/g, "").trim())
    .filter((t) => t.length > 0)
    .map((t) => t.slice(0, 80))
    .slice(0, maxTokens);
}

function tokenLikeParam(t: string): string {
  return `%${t.toLowerCase()}%`;
}

/**
 * Una columna: cada token debe aparecer en esa columna (AND entre tokens).
 * Una palabra = flexible (LIKE); dos o más = todas obligatorias en ese campo.
 */
function addFlexibleColumnAnyToken(
  parts: string[],
  params: (string | number | null)[],
  colExpr: string,
  raw: string
): void {
  const tokens = searchTokens(raw);
  if (tokens.length === 0) return;
  const inner = tokens.map(() => `LOWER(${colExpr}) LIKE ?`).join(" AND ");
  parts.push(`(${inner})`);
  for (const tok of tokens) {
    params.push(tokenLikeParam(tok));
  }
}

/**
 * Búsqueda amplia (`q`): concatena texto útil del producto y exige que cada token aparezca en ese bloque (más
 * flexible que exigir cada token en una sola columna). Tokens con `searchTokensAmplia` (no rompe guiones en códigos).
 * Además, un patrón suelto une trozos con `%` entre espacios, guiones y signos típicos (ej. «ABC 123» vs «ABC-123»).
 */
function addFlexibleBusquedaAmplia(parts: string[], params: (string | number | null)[], raw: string): void {
  const normalized = raw.replace(/[\u200B-\u200D\uFEFF]/g, "").trim().slice(0, 520);
  if (!normalized) return;

  const blob = `LOWER(CONCAT_WS(' ',
    ${sqlDescripcionMostrar("p")},
    IFNULL(p.nombre,''),
    IFNULL(p.codigo,''),
    IFNULL(p.qr_payload,''),
    IFNULL(p.codigo_pieza,''),
    IFNULL(p.descripcion,''),
    IFNULL(p.especificacion,''),
    IFNULL(p.medida,''),
    IFNULL(p.repuesto,''),
    IFNULL(p.procedencia,''),
    IFNULL(p.marca_auto,'')))`;

  const branches: string[] = [];
  const gentleTokens = searchTokensAmplia(normalized);
  if (gentleTokens.length > 0) {
    branches.push(`(${gentleTokens.map(() => `${blob} LIKE ?`).join(" AND ")})`);
    for (const tok of gentleTokens) {
      params.push(tokenLikeParam(tok));
    }
  }

  const loose = normalized
    .toLowerCase()
    .replace(/%/g, "")
    .replace(/[\s,;:\/|._+\-–—()[\]{}'"`´]+/g, "%")
    .replace(/%+/g, "%")
    .replace(/^%+|%+$/g, "");
  if (loose.length >= 2 && loose.includes("%")) {
    branches.push(`(${blob} LIKE ?)`);
    params.push(`%${loose}%`);
  }

  if (branches.length === 0) return;
  parts.push(branches.length === 1 ? branches[0] : `(${branches.join(" OR ")})`);
}

/** Campo «Código» del catálogo admin: solo `productos.codigo` y `productos.qr_payload` (ver `condicionCodigoQrExacta`). */
function addCodigoCatalogoFilter(
  parts: string[],
  params: (string | number | null)[],
  raw: string
): void {
  const frag = condicionCodigoQrExacta(raw, "p");
  if (!frag) return;
  parts.push(frag.sql);
  params.push(...frag.params);
}

function buildWhere(f: CatalogoFiltrosInput): { sql: string; params: (string | number | null)[] } {
  const parts: string[] = [];
  const params: (string | number | null)[] = [];

  if (f.estado === "activo" || f.estado === "inactivo") {
    parts.push("p.estado = ?");
    params.push(f.estado);
  }

  addFlexibleBusquedaAmplia(parts, params, f.q);
  addCodigoCatalogoFilter(parts, params, f.codigo);
  addFlexibleColumnAnyToken(
    parts,
    params,
    "IFNULL(p.codigo_pieza,'')",
    normalizarCodigoPiezaProducto(f.codigo_pieza) ?? f.codigo_pieza
  );
  addFlexibleColumnAnyToken(parts, params, "IFNULL(p.especificacion,'')", f.especificacion);
  addFlexibleColumnAnyToken(parts, params, "IFNULL(p.medida,'')", f.medida);
  addFlexibleColumnAnyToken(parts, params, sqlDescripcionMostrar("p"), f.descripcion);
  addFlexibleColumnAnyToken(parts, params, "IFNULL(p.repuesto,'')", f.repuesto);

  if (f.stock === "cero") {
    parts.push(
      "COALESCE((SELECT SUM(i2.stock) FROM inventario i2 WHERE i2.producto_id = p.id), 0) = 0"
    );
  } else if (f.stock === "positivo") {
    parts.push(
      "COALESCE((SELECT SUM(i2.stock) FROM inventario i2 WHERE i2.producto_id = p.id), 0) > 0"
    );
  }

  if (f.sucursalStockId != null && Number.isFinite(f.sucursalStockId) && f.sucursalStockId > 0) {
    parts.push(
      "EXISTS (SELECT 1 FROM inventario i3 WHERE i3.producto_id = p.id AND i3.sucursal_id = ? AND i3.stock > 0)"
    );
    params.push(f.sucursalStockId);
  }

  const sql = parts.length ? `WHERE ${parts.join(" AND ")}` : "";
  return { sql, params };
}

export async function countProductosCatalogo(f: CatalogoFiltrosInput): Promise<number> {
  const { sql, params } = buildWhere(f);
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS c FROM productos p ${sql}`,
    params
  );
  return Number((rows[0] as { c: number }).c);
}

export async function listProductosCatalogo(f: CatalogoFiltrosInput): Promise<ProductoCatalogoRow[]> {
  await ensureProductosProveedorIdColumn();
  const { sql, params } = buildWhere(f);
  const lim = sqlInt(f.pageSize, CATALOGO_FILAS_MAX);
  const off = sqlOffset(f.pageOffset ?? 0, 1_000_000);

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT p.id, p.codigo, p.qr_payload, p.codigo_pieza, p.especificacion, p.descripcion, p.repuesto, p.procedencia,
            p.medida, p.nombre, p.unidad, p.marca_auto,
            COALESCE(
              (SELECT prn.nombre FROM proveedores prn WHERE prn.id = p.proveedor_id LIMIT 1),
              (SELECT pr.nombre
               FROM compra_detalle cd
               INNER JOIN compras c ON c.id = cd.compra_id AND c.estado = 'confirmada'
               INNER JOIN proveedores pr ON pr.id = c.proveedor_id
               WHERE cd.producto_id = p.id
               ORDER BY c.fecha DESC, cd.id DESC
               LIMIT 1)
            ) AS proveedor_nombre,
            p.precio_venta_lista_bs, p.precio_venta_lista_usd,
            p.punto_tope, p.estado,
            COALESCE(
              (SELECT cd.precio_compra_unitario_bs
               FROM compra_detalle cd
               INNER JOIN compras c ON c.id = cd.compra_id AND c.estado = 'confirmada'
               WHERE cd.producto_id = p.id
               ORDER BY c.fecha DESC, cd.id DESC
               LIMIT 1),
              (SELECT CAST(l.costo_unitario_bs AS CHAR)
               FROM lotes l
               WHERE l.producto_id = p.id
               ORDER BY l.id DESC
               LIMIT 1)
            ) AS precio_compra_unitario_bs,
            COALESCE(
              (SELECT cd.precio_compra_unitario_usd
               FROM compra_detalle cd
               INNER JOIN compras c ON c.id = cd.compra_id AND c.estado = 'confirmada'
               WHERE cd.producto_id = p.id
               ORDER BY c.fecha DESC, cd.id DESC
               LIMIT 1),
              (SELECT CAST(l.costo_unitario_usd AS CHAR)
               FROM lotes l
               WHERE l.producto_id = p.id
               ORDER BY l.id DESC
               LIMIT 1)
            ) AS precio_compra_unitario_usd,
            COALESCE((SELECT SUM(i.stock) FROM inventario i WHERE i.producto_id = p.id), 0) AS stock_total,
            (SELECT GROUP_CONCAT(pi.url_imagen ORDER BY pi.orden ASC, pi.id ASC SEPARATOR '\t')
               FROM producto_imagenes pi WHERE pi.producto_id = p.id) AS imagenes_concat
     FROM productos p
     ${sql}
     ORDER BY LOWER(p.nombre) ASC, LOWER(p.codigo) ASC, p.id ASC
     LIMIT ${lim} OFFSET ${off}`,
    params
  );
  return (rows as (ProductoCatalogoRow & { imagenes_concat?: string | null })[]).map(
    ({ imagenes_concat, ...r }) => ({
      ...r,
      imagenes_urls: parseImagenesGroupConcat(imagenes_concat),
    })
  );
}

export async function listInventarioPorProductoIds(
  productoIds: number[]
): Promise<InventarioStockCell[]> {
  if (productoIds.length === 0) return [];
  const placeholders = productoIds.map(() => "?").join(",");
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT producto_id, sucursal_id, stock
     FROM inventario
     WHERE producto_id IN (${placeholders})`,
    productoIds
  );
  return rows as InventarioStockCell[];
}

/** Query string para enlaces de paginación y pestañas de sucursal (solo incluye valores no vacíos). */
export type ProductoCatalogoRowConStock = ProductoCatalogoRow & {
  stocksPorSucursal: Map<number, number>;
};

export function mergeStocksEnFilas(
  rows: ProductoCatalogoRow[],
  inv: InventarioStockCell[]
): ProductoCatalogoRowConStock[] {
  const m = new Map<number, Map<number, number>>();
  for (const c of inv) {
    if (!m.has(c.producto_id)) m.set(c.producto_id, new Map());
    m.get(c.producto_id)!.set(c.sucursal_id, c.stock);
  }
  return rows.map((r) => ({
    ...r,
    stocksPorSucursal: m.get(r.id) ?? new Map(),
  }));
}

/** Quita precio de compra antes de enviar el catálogo al cliente (p. ej. panel cajero). */
export function stripPrecioCompraCatalogoRows(
  rows: ProductoCatalogoRowConStock[]
): ProductoCatalogoRowConStock[] {
  return rows.map(({ precio_compra_unitario_bs, precio_compra_unitario_usd, ...rest }) => ({
    ...rest,
    precio_compra_unitario_bs: null,
    precio_compra_unitario_usd: null,
  }));
}

export function stringifyCatalogoFiltros(
  f: CatalogoFiltrosInput,
  overrides?: Partial<CatalogoFiltrosInput>
): string {
  const m = { ...f, ...overrides };
  const p = new URLSearchParams();
  if (m.q.trim()) p.set("q", m.q.trim());
  if (m.codigo.trim()) p.set("codigo", m.codigo.trim());
  if (m.codigo_pieza.trim()) p.set("codigo_pieza", m.codigo_pieza.trim());
  if (m.especificacion.trim()) p.set("especificacion", m.especificacion.trim());
  if (m.medida.trim()) p.set("medida", m.medida.trim());
  if (m.descripcion.trim()) p.set("descripcion", m.descripcion.trim());
  if (m.repuesto.trim()) p.set("repuesto", m.repuesto.trim());
  if (m.stock) p.set("stock", m.stock);
  if (m.sucursalStockId != null) p.set("sucursal", String(m.sucursalStockId));
  if (m.estado === "") p.set("estado", "todos");
  else if (m.estado === "inactivo") p.set("estado", "inactivo");
  if (m.pageSize !== CATALOGO_FILAS_DEFAULT) p.set("perPage", String(m.pageSize));
  if (m.pageOffset > 0) p.set("pageOffset", String(m.pageOffset));
  const s = p.toString();
  return s ? `?${s}` : "";
}

function parseCatalogoFiltrosCore(s: (k: string) => string): CatalogoFiltrosInput {
  const stockRaw = s("stock").trim();
  const stock: CatalogoFiltrosInput["stock"] =
    stockRaw === "cero" || stockRaw === "positivo" ? stockRaw : "";

  const est = s("estado").trim();
  let estado: CatalogoFiltrosInput["estado"];
  if (est === "todos" || est === "all") estado = "";
  else if (est === "inactivo") estado = "inactivo";
  else estado = "activo";

  const sucRaw = Number(s("sucursal").trim());
  const sucursalStockId = Number.isFinite(sucRaw) && sucRaw > 0 ? sucRaw : null;

  const perRaw = Number(s("perPage").trim());
  const pageSize =
    Number.isFinite(perRaw) && perRaw >= 10 ? sqlInt(perRaw, CATALOGO_FILAS_MAX) : CATALOGO_FILAS_DEFAULT;

  const pageOffRaw = Number(s("pageOffset").trim());
  /** OFFSET puede ser 0; no usar `sqlInt` (su mínimo es 1 y rompe la primera página). */
  const pageOffset =
    Number.isFinite(pageOffRaw) && pageOffRaw >= 0
      ? Math.min(Math.trunc(pageOffRaw), 1_000_000)
      : 0;

  const codigo = s("codigo").trim();
  const qRaw = s("q").trim();
  const codigoPiezaRaw = normalizarCodigoPiezaProducto(s("codigo_pieza")) ?? "";
  /**
   * Un solo criterio “principal” de texto: si hay campo «Código», no mezclar con `q` ni con
   * «Código pieza» en el mismo GET (AND devolvía 0 filas con frecuencia).
   */
  const q = codigo ? "" : qRaw;
  const codigo_pieza = codigo ? "" : codigoPiezaRaw;

  return {
    q,
    codigo,
    codigo_pieza,
    especificacion: s("especificacion").trim(),
    medida: s("medida").trim(),
    descripcion: s("descripcion").trim(),
    repuesto: s("repuesto").trim(),
    stock,
    sucursalStockId,
    estado,
    pageSize,
    pageOffset,
  };
}

export function parseCatalogoFiltros(sp: Record<string, string | string[] | undefined>): CatalogoFiltrosInput {
  const s = (k: string) => {
    const v = sp[k];
    const raw = Array.isArray(v) ? v[0] ?? "" : v ?? "";
    return typeof raw === "string" ? raw : String(raw);
  };
  return parseCatalogoFiltrosCore(s);
}

/** Misma semántica que `parseCatalogoFiltros` pero leyendo un cuerpo JSON (POST). */
export function parseCatalogoFiltrosFromJsonBody(b: Record<string, unknown>): CatalogoFiltrosInput {
  const s = (k: string): string => {
    const v = b[k];
    if (typeof v === "string") return v.trim();
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
    return "";
  };
  return parseCatalogoFiltrosCore(s);
}
