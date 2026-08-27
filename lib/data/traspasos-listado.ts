import "server-only";

import { pool } from "@/lib/db";
import { sqlInt } from "@/lib/data/sql-utils";
import type { RowDataPacket } from "mysql2";

export type TraspasoListadoRow = {
  referenciaId: number;
  fecha: Date;
  nota: string | null;
  origenNombre: string;
  destinoNombre: string;
  usuarioNombre: string;
  cantidadLineas: number;
  cantidadUnidades: number;
};

export type TraspasoDetalleHeader = {
  referenciaId: number;
  fecha: Date;
  nota: string | null;
  origenNombre: string;
  destinoNombre: string;
  usuarioNombre: string;
  cantidadLineas: number;
  cantidadUnidades: number;
};

export type TraspasoDetalleLineaRow = {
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

export async function listTraspasosAdmin(opts: {
  fechaDesde: string;
  fechaHasta: string;
  sucursalId?: number | null;
  limit?: number;
}): Promise<TraspasoListadoRow[]> {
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
            so.nombre AS origen_nombre,
            sd.nombre AS destino_nombre,
            COALESCE(NULLIF(TRIM(u.nombre_completo), ''), u.username, '—') AS usuario_nombre
     FROM (
       SELECT sal.referencia_id,
              MIN(sal.fecha) AS fecha,
              MAX(sal.nota) AS nota,
              MAX(sal.usuario_id) AS usuario_id,
              MAX(sal.sucursal_id) AS sucursal_origen_id,
              (
                SELECT MIN(ent.sucursal_id)
                FROM movimientos_inventario ent
                WHERE ent.referencia_tipo = 'traspaso'
                  AND ent.referencia_id = sal.referencia_id
                  AND ent.tipo = 'entrada'
              ) AS sucursal_destino_id,
              COUNT(DISTINCT sal.producto_id) AS cantidad_lineas,
              COALESCE(SUM(sal.cantidad), 0) AS cantidad_unidades
       FROM movimientos_inventario sal
       WHERE sal.referencia_tipo = 'traspaso'
         AND sal.tipo = 'salida'
         AND DATE(sal.fecha) >= ?
         AND DATE(sal.fecha) <= ?
       GROUP BY sal.referencia_id
     ) g
     INNER JOIN sucursales so ON so.id = g.sucursal_origen_id
     INNER JOIN sucursales sd ON sd.id = g.sucursal_destino_id
     INNER JOIN usuarios u ON u.id = g.usuario_id
     WHERE (? IS NULL OR g.sucursal_origen_id = ? OR g.sucursal_destino_id = ?)
     ORDER BY g.fecha DESC, g.referencia_id DESC
     LIMIT ${lim}`,
    [d1, d2, sucursalId, sucursalId, sucursalId]
  );

  return (rows as RowDataPacket[]).map((r) => ({
    referenciaId: Number(r.referencia_id),
    fecha: r.fecha instanceof Date ? r.fecha : new Date(String(r.fecha)),
    nota: r.nota != null && String(r.nota).trim() !== "" ? String(r.nota).trim() : null,
    origenNombre: String(r.origen_nombre ?? "—"),
    destinoNombre: String(r.destino_nombre ?? "—"),
    usuarioNombre: String(r.usuario_nombre ?? "—"),
    cantidadLineas: Number(r.cantidad_lineas ?? 0),
    cantidadUnidades: Number(r.cantidad_unidades ?? 0),
  }));
}

export async function sumTotalesTraspasosAdminEnRango(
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
       SELECT sal.referencia_id,
              MAX(sal.sucursal_id) AS sucursal_origen_id,
              (
                SELECT MIN(ent.sucursal_id)
                FROM movimientos_inventario ent
                WHERE ent.referencia_tipo = 'traspaso'
                  AND ent.referencia_id = sal.referencia_id
                  AND ent.tipo = 'entrada'
              ) AS sucursal_destino_id,
              COUNT(DISTINCT sal.producto_id) AS cantidad_lineas,
              COALESCE(SUM(sal.cantidad), 0) AS cantidad_unidades
       FROM movimientos_inventario sal
       WHERE sal.referencia_tipo = 'traspaso'
         AND sal.tipo = 'salida'
         AND DATE(sal.fecha) >= ?
         AND DATE(sal.fecha) <= ?
       GROUP BY sal.referencia_id
     ) g
     WHERE (? IS NULL OR g.sucursal_origen_id = ? OR g.sucursal_destino_id = ?)`,
    [d1, d2, sid, sid, sid]
  );

  const r = rows[0] as RowDataPacket;
  return {
    cantidad: Number(r.cantidad ?? 0),
    cantidadLineas: Number(r.cantidad_lineas ?? 0),
    cantidadUnidades: Number(r.cantidad_unidades ?? 0),
  };
}

export async function getTraspasoDetalleAdmin(referenciaId: number): Promise<{
  header: TraspasoDetalleHeader;
  lineas: TraspasoDetalleLineaRow[];
} | null> {
  if (!Number.isFinite(referenciaId) || referenciaId < 1) return null;

  const [headerRows] = await pool.query<RowDataPacket[]>(
    `SELECT g.referencia_id,
            g.fecha,
            g.nota,
            g.cantidad_lineas,
            g.cantidad_unidades,
            so.nombre AS origen_nombre,
            sd.nombre AS destino_nombre,
            COALESCE(NULLIF(TRIM(u.nombre_completo), ''), u.username, '—') AS usuario_nombre
     FROM (
       SELECT sal.referencia_id,
              MIN(sal.fecha) AS fecha,
              MAX(sal.nota) AS nota,
              MAX(sal.usuario_id) AS usuario_id,
              MAX(sal.sucursal_id) AS sucursal_origen_id,
              (
                SELECT MIN(ent.sucursal_id)
                FROM movimientos_inventario ent
                WHERE ent.referencia_tipo = 'traspaso'
                  AND ent.referencia_id = sal.referencia_id
                  AND ent.tipo = 'entrada'
              ) AS sucursal_destino_id,
              COUNT(DISTINCT sal.producto_id) AS cantidad_lineas,
              COALESCE(SUM(sal.cantidad), 0) AS cantidad_unidades
       FROM movimientos_inventario sal
       WHERE sal.referencia_tipo = 'traspaso'
         AND sal.tipo = 'salida'
         AND sal.referencia_id = ?
       GROUP BY sal.referencia_id
     ) g
     INNER JOIN sucursales so ON so.id = g.sucursal_origen_id
     INNER JOIN sucursales sd ON sd.id = g.sucursal_destino_id
     INNER JOIN usuarios u ON u.id = g.usuario_id
     LIMIT 1`,
    [referenciaId]
  );

  if (headerRows.length === 0) return null;
  const h = headerRows[0] as RowDataPacket;

  const [lineaRows] = await pool.query<RowDataPacket[]>(
    `SELECT sal.id AS movimiento_id,
            sal.producto_id,
            sal.cantidad,
            COALESCE(NULLIF(TRIM(p.codigo), ''), '—') AS codigo,
            COALESCE(NULLIF(TRIM(p.codigo_pieza), ''), '—') AS codigo_pieza,
            COALESCE(NULLIF(TRIM(p.medida), ''), '—') AS medida,
            COALESCE(NULLIF(TRIM(p.nombre), ''), '—') AS nombre,
            NULLIF(TRIM(p.repuesto), '') AS repuesto,
            NULLIF(TRIM(p.unidad), '') AS unidad
     FROM movimientos_inventario sal
     INNER JOIN productos p ON p.id = sal.producto_id
     WHERE sal.referencia_tipo = 'traspaso'
       AND sal.tipo = 'salida'
       AND sal.referencia_id = ?
     ORDER BY p.codigo ASC, sal.id ASC`,
    [referenciaId]
  );

  return {
    header: {
      referenciaId: Number(h.referencia_id),
      fecha: h.fecha instanceof Date ? h.fecha : new Date(String(h.fecha)),
      nota: h.nota != null && String(h.nota).trim() !== "" ? String(h.nota).trim() : null,
      origenNombre: String(h.origen_nombre ?? "—"),
      destinoNombre: String(h.destino_nombre ?? "—"),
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
