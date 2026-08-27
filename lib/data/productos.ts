import "server-only";

import { pool } from "@/lib/db";
import {
  condicionCodigoQrExacta,
  normalizarCodigoPiezaProducto,
  sqlDescripcionMostrar,
} from "@/lib/data/producto-codigo-busqueda-exacta";

/** Quita `.` usado como separador de miles (ej. `1.000` → `1000`). */
function normalizarCodigoQrProducto(codigo: string, qr_payload: string) {
  return {
    codigo: codigo.replace(/\./g, ""),
    qr_payload: qr_payload.replace(/\./g, ""),
  };
}
import { sqlInt } from "@/lib/data/sql-utils";
import type { PoolConnection } from "mysql2/promise";
import type { RowDataPacket, ResultSetHeader } from "mysql2";

let productosProveedorColReady: Promise<void> | null = null;

export async function ensureProductosProveedorIdColumn(): Promise<void> {
  if (!productosProveedorColReady) {
    productosProveedorColReady = (async () => {
      const [cols] = await pool.execute<RowDataPacket[]>(
        `SELECT 1 AS ok
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'productos' AND COLUMN_NAME = 'proveedor_id'
         LIMIT 1`
      );
      if ((cols as RowDataPacket[]).length > 0) return;
      await pool.execute(`ALTER TABLE productos ADD COLUMN proveedor_id INT UNSIGNED NULL`);
      try {
        await pool.execute(`ALTER TABLE productos ADD KEY idx_productos_proveedor (proveedor_id)`);
      } catch {
        /* ya existe */
      }
      try {
        await pool.execute(
          `ALTER TABLE productos
           ADD CONSTRAINT fk_productos_proveedor FOREIGN KEY (proveedor_id) REFERENCES proveedores (id)`
        );
      } catch {
        /* motor sin FK o ya existe */
      }
    })();
  }
  await productosProveedorColReady;
}

export type ProductoListRow = {
  id: number;
  codigo: string;
  nombre: string;
  estado: "activo" | "inactivo";
  precio_venta_lista_bs: string | null;
  marca_auto: string | null;
};

export async function listProductos(limit = 300): Promise<ProductoListRow[]> {
  const lim = sqlInt(limit, 2000);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, codigo, nombre, estado, precio_venta_lista_bs, marca_auto
     FROM productos
     ORDER BY id DESC
     LIMIT ${lim}`
  );
  return rows as ProductoListRow[];
}

export type ProductoBusquedaIngresoRow = {
  id: number;
  codigo: string;
  codigo_pieza: string | null;
  nombre: string;
  qr_payload: string;
  medida: string | null;
  marca_auto: string | null;
  especificacion: string | null;
  repuesto: string | null;
  descripcion: string | null;
  precio_venta_lista_bs: string | null;
  precio_venta_lista_usd: string | null;
  porcentaje_utilidad: string | null;
  punto_tope: string | null;
};

export type ModoBusquedaProductoIngreso = "barra" | "pieza";

/**
 * - barra: solo código de barra / interno y nombre (no mezcla con código pieza).
 * - pieza: solo codigo_pieza OEM/referencia.
 */
export async function searchProductosParaIngreso(
  query: string,
  modo: ModoBusquedaProductoIngreso,
  limit = 40
): Promise<ProductoBusquedaIngresoRow[]> {
  const q = query.trim().slice(0, 120).replace(/%/g, "");
  if (q.length < 1) {
    return [];
  }
  const lim = sqlInt(limit, 100);
  const like = `%${q}%`;

  if (modo === "pieza") {
    const qPieza = normalizarCodigoPiezaProducto(q) ?? "";
    if (!qPieza) return [];
    const likePieza = `%${qPieza}%`;
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, codigo, codigo_pieza, nombre, qr_payload, medida, marca_auto, especificacion, repuesto, descripcion,
              precio_venta_lista_bs, precio_venta_lista_usd, porcentaje_utilidad, punto_tope
       FROM productos
       WHERE estado = 'activo'
         AND codigo_pieza IS NOT NULL
         AND TRIM(codigo_pieza) <> ''
         AND codigo_pieza LIKE ?
       ORDER BY (codigo_pieza = ?) DESC, LENGTH(codigo_pieza) ASC, codigo ASC
       LIMIT ${lim}`,
      [likePieza, qPieza]
    );
    return rows as ProductoBusquedaIngresoRow[];
  }

  const frag = condicionCodigoQrExacta(q, "p");
  if (!frag) {
    return [];
  }
  const likeNombre = `%${q.toLowerCase()}%`;
  const descMostrar = sqlDescripcionMostrar("p");
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, codigo, codigo_pieza, nombre, qr_payload, medida, marca_auto, especificacion, repuesto, descripcion,
            precio_venta_lista_bs, precio_venta_lista_usd, porcentaje_utilidad, punto_tope
     FROM productos p
     WHERE estado = 'activo'
       AND (${frag.sql} OR LOWER(p.nombre) LIKE ? OR LOWER(${descMostrar}) LIKE ?)
     ORDER BY (p.codigo = ?) DESC, (IFNULL(p.qr_payload,'') = ?) DESC, LENGTH(p.codigo) ASC, p.nombre ASC, p.codigo ASC
     LIMIT ${lim}`,
    [...frag.params, likeNombre, likeNombre, q, q]
  );
  return rows as ProductoBusquedaIngresoRow[];
}

export type ProductoFullRow = {
  id: number;
  codigo: string;
  qr_payload: string;
  codigo_pieza: string | null;
  nombre: string;
  especificacion: string | null;
  repuesto: string | null;
  procedencia: string | null;
  medida: string | null;
  descripcion: string | null;
  unidad: string | null;
  marca_auto: string | null;
  precio_venta_lista_bs: string | null;
  precio_venta_lista_usd: string | null;
  porcentaje_utilidad: string | null;
  punto_tope: string | null;
  estado: "activo" | "inactivo";
  proveedor_id: number | null;
  proveedor_nombre: string | null;
};

export async function getProducto(id: number): Promise<ProductoFullRow | null> {
  await ensureProductosProveedorIdColumn();
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT p.id, p.codigo, p.qr_payload, p.codigo_pieza, p.nombre, p.especificacion, p.repuesto, p.procedencia,
            p.medida, p.descripcion, p.unidad, p.marca_auto, p.precio_venta_lista_bs, p.precio_venta_lista_usd,
            p.porcentaje_utilidad, p.punto_tope, p.estado, p.proveedor_id,
            pr.nombre AS proveedor_nombre
     FROM productos p
     LEFT JOIN proveedores pr ON pr.id = p.proveedor_id
     WHERE p.id = ? LIMIT 1`,
    [id]
  );
  const r = rows[0] as ProductoFullRow | undefined;
  return r ?? null;
}

export async function countProductoCodigo(codigo: string, excludeId?: number): Promise<number> {
  const { codigo: codigoNorm } = normalizarCodigoQrProducto(codigo, codigo);
  const [rows] = await pool.execute<RowDataPacket[]>(
    excludeId
      ? `SELECT COUNT(*) AS c FROM productos WHERE codigo = ? AND id <> ?`
      : `SELECT COUNT(*) AS c FROM productos WHERE codigo = ?`,
    excludeId ? [codigoNorm, excludeId] : [codigoNorm]
  );
  return Number((rows[0] as { c: number }).c);
}

export async function countProductoQrPayload(
  qr_payload: string,
  excludeId?: number
): Promise<number> {
  const { qr_payload: qrPayloadNorm } = normalizarCodigoQrProducto(qr_payload, qr_payload);
  const [rows] = await pool.execute<RowDataPacket[]>(
    excludeId
      ? `SELECT COUNT(*) AS c FROM productos WHERE qr_payload = ? AND id <> ?`
      : `SELECT COUNT(*) AS c FROM productos WHERE qr_payload = ?`,
    excludeId ? [qrPayloadNorm, excludeId] : [qrPayloadNorm]
  );
  return Number((rows[0] as { c: number }).c);
}

export type ProductoInsertInput = {
  codigo: string;
  qr_payload: string;
  codigo_pieza: string | null;
  nombre: string;
  especificacion: string | null;
  repuesto: string | null;
  procedencia: string | null;
  medida: string | null;
  descripcion: string | null;
  unidad: string | null;
  marca_auto: string | null;
  precio_venta_lista_bs: number | null;
  precio_venta_lista_usd: number | null;
  porcentaje_utilidad: number | null;
  punto_tope: number | null;
  estado: "activo" | "inactivo";
  proveedor_id?: number | null;
};

const LOCK_NEXT_PRODUCTO_CODIGO = "repuestos_next_producto_codigo_seq";

export async function insertProductoWithConnection(
  conn: PoolConnection,
  input: ProductoInsertInput
): Promise<number> {
  await ensureProductosProveedorIdColumn();
  const { codigo, qr_payload } = normalizarCodigoQrProducto(input.codigo, input.qr_payload);
  const codigo_pieza = normalizarCodigoPiezaProducto(input.codigo_pieza);
  const [res] = await conn.execute<ResultSetHeader>(
    `INSERT INTO productos (
      codigo, qr_payload, codigo_pieza, nombre, especificacion, repuesto, procedencia, medida,
      descripcion, unidad, marca_auto, precio_venta_lista_bs, precio_venta_lista_usd,
      porcentaje_utilidad, punto_tope, estado, proveedor_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      codigo,
      qr_payload,
      codigo_pieza,
      input.nombre,
      input.especificacion,
      input.repuesto,
      input.procedencia,
      input.medida,
      input.descripcion,
      input.unidad,
      input.marca_auto,
      input.precio_venta_lista_bs,
      input.precio_venta_lista_usd,
      input.porcentaje_utilidad,
      input.punto_tope,
      input.estado,
      input.proveedor_id ?? null,
    ]
  );
  return res.insertId;
}

/**
 * Asigna código y QR en secuencia (sin ceros a la izquierda).
 */
export async function insertProductoConCodigoSecuencial(
  input: Omit<ProductoInsertInput, "codigo" | "qr_payload">
): Promise<{ id: number; codigo: string; qr_payload: string }> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [lockRows] = await conn.query<RowDataPacket[]>(
      "SELECT GET_LOCK(?, 20) AS l",
      [LOCK_NEXT_PRODUCTO_CODIGO]
    );
    if (Number((lockRows[0] as { l: number }).l) !== 1) {
      await conn.rollback();
      throw new Error("No se pudo reservar el código de producto (lock).");
    }
    try {
      const [rows] = await conn.query<RowDataPacket[]>(
        `SELECT GREATEST(
           COALESCE(
             (SELECT MAX(CAST(p.codigo AS UNSIGNED))
              FROM productos p
              WHERE p.codigo REGEXP '^[0-9]+$'),
             0
           ) + 1,
           COALESCE(
           (SELECT t.AUTO_INCREMENT FROM information_schema.TABLES t
            WHERE t.TABLE_SCHEMA = DATABASE() AND t.TABLE_NAME = 'productos' LIMIT 1),
           (SELECT COALESCE(MAX(p.id), 0) + 1 FROM productos p)
           )
         ) AS n`
      );
      let n = Number((rows[0] as { n: number | bigint | null }).n);
      if (!Number.isFinite(n) || n < 1) {
        n = 1;
      }

      let codigo = "";
      let qr_payload = "";
      let found = false;
      for (let i = 0; i < 20000; i++) {
        codigo = String(n);
        qr_payload = codigo;
        const padded = String(n).padStart(6, "0");
        const [dupeRows] = await conn.query<RowDataPacket[]>(
          `SELECT 1 FROM productos
           WHERE codigo IN (?, ?) OR qr_payload IN (?, ?)
           LIMIT 1`,
          [codigo, padded, codigo, padded]
        );
        if ((dupeRows as RowDataPacket[]).length === 0) {
          found = true;
          break;
        }
        n += 1;
      }
      if (!found) {
        throw new Error("No se pudo generar un código de producto único.");
      }
      const id = await insertProductoWithConnection(conn, {
        ...input,
        codigo,
        qr_payload,
      });
      await conn.commit();
      return { id, codigo, qr_payload };
    } finally {
      await conn.query("SELECT RELEASE_LOCK(?)", [LOCK_NEXT_PRODUCTO_CODIGO]);
    }
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export async function insertProducto(input: ProductoInsertInput): Promise<number> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const id = await insertProductoWithConnection(conn, input);
    await conn.commit();
    return id;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export type ProductoUpdateInput = {
  codigo: string;
  qr_payload: string;
  codigo_pieza: string | null;
  nombre: string;
  especificacion: string | null;
  repuesto: string | null;
  procedencia: string | null;
  medida: string | null;
  descripcion: string | null;
  unidad: string | null;
  marca_auto: string | null;
  precio_venta_lista_bs: number | null;
  precio_venta_lista_usd: number | null;
  porcentaje_utilidad: number | null;
  punto_tope: number | null;
  estado: "activo" | "inactivo";
  proveedor_id?: number | null;
};

export async function updateProducto(id: number, input: ProductoUpdateInput): Promise<void> {
  await ensureProductosProveedorIdColumn();
  const { codigo, qr_payload } = normalizarCodigoQrProducto(input.codigo, input.qr_payload);
  const codigo_pieza = normalizarCodigoPiezaProducto(input.codigo_pieza);
  await pool.execute(
    `UPDATE productos SET
      codigo = ?, qr_payload = ?, codigo_pieza = ?, nombre = ?, especificacion = ?, repuesto = ?,
      procedencia = ?, medida = ?, descripcion = ?, unidad = ?, marca_auto = ?,
      precio_venta_lista_bs = ?, precio_venta_lista_usd = ?, porcentaje_utilidad = ?, punto_tope = ?, estado = ?,
      proveedor_id = ?
     WHERE id = ?`,
    [
      codigo,
      qr_payload,
      codigo_pieza,
      input.nombre,
      input.especificacion,
      input.repuesto,
      input.procedencia,
      input.medida,
      input.descripcion,
      input.unidad,
      input.marca_auto,
      input.precio_venta_lista_bs,
      input.precio_venta_lista_usd,
      input.porcentaje_utilidad,
      input.punto_tope,
      input.estado,
      input.proveedor_id ?? null,
      id,
    ]
  );
}

export async function updateProductoWithConnection(
  conn: PoolConnection,
  id: number,
  input: ProductoUpdateInput
): Promise<void> {
  await ensureProductosProveedorIdColumn();
  const { codigo, qr_payload } = normalizarCodigoQrProducto(input.codigo, input.qr_payload);
  const codigo_pieza = normalizarCodigoPiezaProducto(input.codigo_pieza);
  await conn.execute(
    `UPDATE productos SET
      codigo = ?, qr_payload = ?, codigo_pieza = ?, nombre = ?, especificacion = ?, repuesto = ?,
      procedencia = ?, medida = ?, descripcion = ?, unidad = ?, marca_auto = ?,
      precio_venta_lista_bs = ?, precio_venta_lista_usd = ?, porcentaje_utilidad = ?, punto_tope = ?, estado = ?,
      proveedor_id = ?
     WHERE id = ?`,
    [
      codigo,
      qr_payload,
      codigo_pieza,
      input.nombre,
      input.especificacion,
      input.repuesto,
      input.procedencia,
      input.medida,
      input.descripcion,
      input.unidad,
      input.marca_auto,
      input.precio_venta_lista_bs,
      input.precio_venta_lista_usd,
      input.porcentaje_utilidad,
      input.punto_tope,
      input.estado,
      input.proveedor_id ?? null,
      id,
    ]
  );
}

export async function listProductoImagenes(productoId: number): Promise<string[]> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT url_imagen FROM producto_imagenes WHERE producto_id = ? ORDER BY orden ASC, id ASC`,
    [productoId]
  );
  return (rows as { url_imagen: string }[]).map((r) => r.url_imagen);
}

export async function replaceProductoImagenes(
  productoId: number,
  urls: string[]
): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await replaceProductoImagenesWithConnection(conn, productoId, urls);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export async function replaceProductoImagenesWithConnection(
  conn: PoolConnection,
  productoId: number,
  urls: string[]
): Promise<void> {
  await conn.execute(`DELETE FROM producto_imagenes WHERE producto_id = ?`, [productoId]);
  let orden = 0;
  for (const url of urls) {
    const u = url.trim();
    if (!u) continue;
    await conn.execute(
      `INSERT INTO producto_imagenes (producto_id, url_imagen, orden) VALUES (?, ?, ?)`,
      [productoId, u, orden]
    );
    orden += 1;
  }
}

export type ProductoUltimaCompraPrecio = {
  precio_compra_unitario_bs: string | null;
  precio_compra_unitario_usd: string | null;
};

/** Precio unitario de la última compra (pendiente o confirmada) o lote más reciente del producto. */
export async function getProductoUltimaCompraPrecio(
  productoId: number
): Promise<ProductoUltimaCompraPrecio | null> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT cd.precio_compra_unitario_bs, cd.precio_compra_unitario_usd
     FROM compra_detalle cd
     INNER JOIN compras c ON c.id = cd.compra_id AND c.estado IN ('confirmada', 'pendiente')
     WHERE cd.producto_id = ?
     ORDER BY c.fecha DESC, cd.id DESC
     LIMIT 1`,
    [productoId]
  );
  const r = rows[0] as ProductoUltimaCompraPrecio | undefined;
  if (r && (r.precio_compra_unitario_bs != null || r.precio_compra_unitario_usd != null)) {
    return r;
  }

  // Fallback si no hay compras en compra_detalle pero sí lotes
  const [lotesRows] = await pool.execute<RowDataPacket[]>(
    `SELECT CAST(costo_unitario_bs AS CHAR) AS precio_compra_unitario_bs,
            CAST(costo_unitario_usd AS CHAR) AS precio_compra_unitario_usd
     FROM lotes
     WHERE producto_id = ?
     ORDER BY id DESC
     LIMIT 1`,
    [productoId]
  );
  const lr = lotesRows[0] as ProductoUltimaCompraPrecio | undefined;
  return lr ?? null;
}

/**
 * Actualiza el costo de compra en lotes y en el último detalle de compra del producto.
 */
export async function updateProductoCostoYPrecioCompra(
  productoId: number,
  input: {
    precio_compra_unitario_bs: number | null;
    precio_compra_unitario_usd: number | null;
  }
): Promise<void> {
  const bs = input.precio_compra_unitario_bs;
  const usd = input.precio_compra_unitario_usd;
  if (bs == null && usd == null) return;

  // 1. Actualizar lotes asociados al producto (para FIFO, costos de inventario y margen)
  await pool.execute(
    `UPDATE lotes
     SET costo_unitario_bs = COALESCE(?, costo_unitario_bs),
         costo_unitario_usd = COALESCE(?, costo_unitario_usd)
     WHERE producto_id = ?`,
    [bs, usd, productoId]
  );

  // 2. Actualizar la última línea de compra_detalle si existe
  await pool.execute(
    `UPDATE compra_detalle
     SET precio_compra_unitario_bs = COALESCE(?, precio_compra_unitario_bs),
         precio_compra_unitario_usd = COALESCE(?, precio_compra_unitario_usd)
     WHERE id = (
       SELECT id FROM (
         SELECT cd.id
         FROM compra_detalle cd
         WHERE cd.producto_id = ?
         ORDER BY cd.id DESC
         LIMIT 1
       ) AS tmp
     )`,
    [bs, usd, productoId]
  );
}

/**
 * Recalcula precio de venta en Bs usando el precio USD de cada producto.
 * Si hay punto tope, conserva la misma diferencia absoluta respecto al precio lista
 * (nuevo_tope = nuevo_lista + (tope_anterior - lista_anterior)).
 * Devuelve la cantidad de filas afectadas.
 */
export async function refreshPrecioVentaBsDesdeTipoCambio(valorBsPorUsd: number): Promise<number> {
  const tc = Number(valorBsPorUsd);
  if (!Number.isFinite(tc) || tc <= 0) return 0;
  const [res] = await pool.execute<ResultSetHeader>(
    `UPDATE productos
     SET punto_tope = CASE
           WHEN punto_tope IS NOT NULL AND precio_venta_lista_bs IS NOT NULL
           THEN ROUND(ROUND(precio_venta_lista_usd * ?, 2) + (punto_tope - precio_venta_lista_bs), 2)
           ELSE punto_tope
         END,
         precio_venta_lista_bs = ROUND(precio_venta_lista_usd * ?, 2)
     WHERE precio_venta_lista_usd IS NOT NULL`,
    [tc, tc]
  );
  return res.affectedRows;
}
