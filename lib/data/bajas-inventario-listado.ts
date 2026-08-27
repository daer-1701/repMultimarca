import "server-only";

import { pool } from "@/lib/db";
import { sqlInt } from "@/lib/data/sql-utils";
import type { RowDataPacket } from "mysql2";

export function extraerMotivoBaja(notaRaw: string | null): {
  motivo: string | null;
  tieneMotivo: boolean;
} {
  if (!notaRaw) return { motivo: null, tieneMotivo: false };
  const texto = notaRaw.replace(/\s*·\s*ref\s+\d+$/i, "").trim();
  if (texto.toLowerCase() === "baja de inventario" || texto === "") {
    return { motivo: null, tieneMotivo: false };
  }
  return { motivo: texto, tieneMotivo: true };
}

export type BajaListadoRow = {
  referenciaId: number;
  fecha: Date;
  notaOriginal: string | null;
  motivo: string | null;
  tieneMotivo: boolean;
  sucursalNombre: string;
  usuarioNombre: string;
  cantidadLineas: number;
  cantidadUnidades: number;
};

export type BajaDetalleHeader = {
  referenciaId: number;
  fecha: Date;
  notaOriginal: string | null;
  motivo: string | null;
  tieneMotivo: boolean;
  sucursalNombre: string;
  usuarioNombre: string;
  cantidadLineas: number;
  cantidadUnidades: number;
};

export type BajaDetalleLineaRow = {
  movimientoId: number;
  productoId: number;
  codigo: string;
  codigoPieza: string;
  medida: string;
  nombre: string;
  repuesto: string | null;
  unidad: string | null;
  cantidad: number;
};

export async function listBajasAdmin(opts: {
  fechaDesde: string;
  fechaHasta: string;
  sucursalId?: number | null;
  limit?: number;
}): Promise<BajaListadoRow[]> {
  const d1 = opts.fechaDesde.trim();
  const d2 = opts.fechaHasta.trim();
  if (!d1 || !d2) return [];

  const sucursalId =
    opts.sucursalId != null && Number.isFinite(opts.sucursalId) && opts.sucursalId > 0
      ? opts.sucursalId
      : null;
  const lim = sqlInt(opts.limit ?? 500, 5000);

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT g.referencia_id,
            g.fecha,
            g.nota,
            g.cantidad_lineas,
            g.cantidad_unidades,
            s.nombre AS sucursal_nombre,
            COALESCE(NULLIF(TRIM(u.nombre_completo), ''), u.username, '—') AS usuario_nombre
     FROM (
       SELECT m.referencia_id,
              MIN(m.fecha) AS fecha,
              MAX(m.nota) AS nota,
              MAX(m.usuario_id) AS usuario_id,
              MAX(m.sucursal_id) AS sucursal_id,
              COUNT(DISTINCT m.producto_id) AS cantidad_lineas,
              COALESCE(SUM(m.cantidad), 0) AS cantidad_unidades
       FROM movimientos_inventario m
       WHERE m.referencia_tipo = 'baja'
         AND m.tipo = 'salida'
         AND DATE(m.fecha) >= ?
         AND DATE(m.fecha) <= ?
       GROUP BY m.referencia_id
     ) g
     INNER JOIN sucursales s ON s.id = g.sucursal_id
     LEFT JOIN usuarios u ON u.id = g.usuario_id
     WHERE (? IS NULL OR g.sucursal_id = ?)
     ORDER BY g.fecha DESC, g.referencia_id DESC
     LIMIT ${lim}`,
    [d1, d2, sucursalId, sucursalId]
  );

  return (rows as RowDataPacket[]).map((r) => {
    const notaRaw = r.nota != null && String(r.nota).trim() !== "" ? String(r.nota).trim() : null;
    const { motivo, tieneMotivo } = extraerMotivoBaja(notaRaw);
    return {
      referenciaId: Number(r.referencia_id),
      fecha: r.fecha instanceof Date ? r.fecha : new Date(String(r.fecha)),
      notaOriginal: notaRaw,
      motivo,
      tieneMotivo,
      sucursalNombre: String(r.sucursal_nombre ?? "—"),
      usuarioNombre: String(r.usuario_nombre ?? "—"),
      cantidadLineas: Number(r.cantidad_lineas ?? 0),
      cantidadUnidades: Number(r.cantidad_unidades ?? 0),
    };
  });
}

export async function sumTotalesBajasAdminEnRango(
  fechaDesde: string,
  fechaHasta: string,
  sucursalId?: number | null
): Promise<{ cantidad: number; cantidadLineas: number; cantidadUnidades: number }> {
  const d1 = fechaDesde.trim();
  const d2 = fechaHasta.trim();
  if (!d1 || !d2) return { cantidad: 0, cantidadLineas: 0, cantidadUnidades: 0 };

  const sid =
    sucursalId != null && Number.isFinite(sucursalId) && sucursalId > 0 ? sucursalId : null;

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS cantidad,
            COALESCE(SUM(g.cantidad_lineas), 0) AS cantidad_lineas,
            COALESCE(SUM(g.cantidad_unidades), 0) AS cantidad_unidades
     FROM (
       SELECT m.referencia_id,
              MAX(m.sucursal_id) AS sucursal_id,
              COUNT(DISTINCT m.producto_id) AS cantidad_lineas,
              COALESCE(SUM(m.cantidad), 0) AS cantidad_unidades
       FROM movimientos_inventario m
       WHERE m.referencia_tipo = 'baja'
         AND m.tipo = 'salida'
         AND DATE(m.fecha) >= ?
         AND DATE(m.fecha) <= ?
       GROUP BY m.referencia_id
     ) g
     WHERE (? IS NULL OR g.sucursal_id = ?)`,
    [d1, d2, sid, sid]
  );

  const r = rows[0] as RowDataPacket;
  return {
    cantidad: Number(r.cantidad ?? 0),
    cantidadLineas: Number(r.cantidad_lineas ?? 0),
    cantidadUnidades: Number(r.cantidad_unidades ?? 0),
  };
}

export async function getBajaDetalleAdmin(referenciaId: number): Promise<{
  header: BajaDetalleHeader;
  lineas: BajaDetalleLineaRow[];
} | null> {
  if (!Number.isFinite(referenciaId) || referenciaId < 1) return null;

  const [headerRows] = await pool.query<RowDataPacket[]>(
    `SELECT g.referencia_id,
            g.fecha,
            g.nota,
            g.cantidad_lineas,
            g.cantidad_unidades,
            s.nombre AS sucursal_nombre,
            COALESCE(NULLIF(TRIM(u.nombre_completo), ''), u.username, '—') AS usuario_nombre
     FROM (
       SELECT m.referencia_id,
              MIN(m.fecha) AS fecha,
              MAX(m.nota) AS nota,
              MAX(m.usuario_id) AS usuario_id,
              MAX(m.sucursal_id) AS sucursal_id,
              COUNT(DISTINCT m.producto_id) AS cantidad_lineas,
              COALESCE(SUM(m.cantidad), 0) AS cantidad_unidades
       FROM movimientos_inventario m
       WHERE m.referencia_tipo = 'baja'
         AND m.tipo = 'salida'
         AND m.referencia_id = ?
       GROUP BY m.referencia_id
     ) g
     INNER JOIN sucursales s ON s.id = g.sucursal_id
     LEFT JOIN usuarios u ON u.id = g.usuario_id
     LIMIT 1`,
    [referenciaId]
  );

  if (headerRows.length === 0) return null;
  const h = headerRows[0] as RowDataPacket;
  const notaRaw = h.nota != null && String(h.nota).trim() !== "" ? String(h.nota).trim() : null;
  const { motivo, tieneMotivo } = extraerMotivoBaja(notaRaw);

  const [lineaRows] = await pool.query<RowDataPacket[]>(
    `SELECT m.id AS movimiento_id,
            m.producto_id,
            m.cantidad,
            COALESCE(NULLIF(TRIM(p.codigo), ''), '—') AS codigo,
            COALESCE(NULLIF(TRIM(p.codigo_pieza), ''), '—') AS codigo_pieza,
            COALESCE(NULLIF(TRIM(p.medida), ''), '—') AS medida,
            COALESCE(NULLIF(TRIM(p.nombre), ''), '—') AS nombre,
            NULLIF(TRIM(p.repuesto), '') AS repuesto,
            NULLIF(TRIM(p.unidad), '') AS unidad
     FROM movimientos_inventario m
     INNER JOIN productos p ON p.id = m.producto_id
     WHERE m.referencia_tipo = 'baja'
       AND m.tipo = 'salida'
       AND m.referencia_id = ?
     ORDER BY p.codigo ASC, m.id ASC`,
    [referenciaId]
  );

  return {
    header: {
      referenciaId: Number(h.referencia_id),
      fecha: h.fecha instanceof Date ? h.fecha : new Date(String(h.fecha)),
      notaOriginal: notaRaw,
      motivo,
      tieneMotivo,
      sucursalNombre: String(h.sucursal_nombre ?? "—"),
      usuarioNombre: String(h.usuario_nombre ?? "—"),
      cantidadLineas: Number(h.cantidad_lineas ?? 0),
      cantidadUnidades: Number(h.cantidad_unidades ?? 0),
    },
    lineas: (lineaRows as RowDataPacket[]).map((r) => ({
      movimientoId: Number(r.movimiento_id),
      productoId: Number(r.producto_id),
      codigo: String(r.codigo ?? "—"),
      codigoPieza: String(r.codigo_pieza ?? "—"),
      medida: String(r.medida ?? "—"),
      nombre: String(r.nombre ?? "—"),
      repuesto: r.repuesto != null && String(r.repuesto).trim() !== "" ? String(r.repuesto) : null,
      unidad: r.unidad != null && String(r.unidad).trim() !== "" ? String(r.unidad) : null,
      cantidad: Number(r.cantidad ?? 0),
    })),
  };
}
