import "server-only";

import { pool } from "@/lib/db";
import { getProveedorActivo } from "@/lib/data/proveedores";
import {
  getProducto,
  replaceProductoImagenesWithConnection,
  updateProductoWithConnection,
  type ProductoUpdateInput,
} from "@/lib/data/productos";
import { getSucursal } from "@/lib/data/sucursales";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

export type TipoPagoCompra = "efectivo" | "qr" | "tarjeta" | "credito";

export type LineaIngresoInput = {
  productoId: number;
  cantidad: number;
  precioCompraUnitBs: number;
  /** Si es null, se calcula con tipo de cambio. */
  precioCompraUnitUsd: number | null;
  /** null = mantener catálogo */
  precioVentaRefBs: number | null;
  precioVentaRefUsd: number | null;
  porcentajeUtilidad: number | null;
  puntoTope: number | null;
  qrPayload: string;
  /** Si viene vacío se conserva el catálogo. */
  codigoPiezaLinea: string;
  medida: string;
  descripcion: string;
  repuesto: string;
  imagenesUrls: string[];
  /** Si true, se aplica la lista de URLs (vacía borra la galería). */
  reemplazarImagenes: boolean;
};

export type IngresoCompraInput = {
  usuarioId: number;
  sucursalId: number;
  proveedorId: number;
  tipoPago: TipoPagoCompra;
  tipoCambioId: number;
  tipoCambioSnapshot: number;
  /** % flete sobre precio compra unitario (USD): costo final = compra × (1 + %/100). */
  pctFlete: number;
  numeroDocumento: string | null;
  observaciones: string | null;
  /** @deprecated Usar pctFlete por unidad; se ignora si pctFlete > 0 o siempre. */
  fleteTotalBsManual: number | null;
  lineas: LineaIngresoInput[];
};

import { costoConFleteUsd, round2, round4 } from "@/lib/precio-utilidad";

function strNum(s: string | null | undefined): number | null {
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function pickNum(
  lineVal: number | null | undefined,
  dbVal: number | null
): number | null {
  if (lineVal !== null && lineVal !== undefined) return lineVal;
  return dbVal;
}

function buildProductoPatch(
  p: NonNullable<Awaited<ReturnType<typeof getProducto>>>,
  line: LineaIngresoInput
): ProductoUpdateInput {
  return {
    codigo: p.codigo,
    qr_payload: line.qrPayload.trim() || p.qr_payload,
    codigo_pieza: line.codigoPiezaLinea.trim() || p.codigo_pieza,
    nombre: p.nombre,
    especificacion: p.especificacion,
    repuesto: line.repuesto.trim() || p.repuesto,
    procedencia: p.procedencia,
    medida: line.medida.trim() || null,
    descripcion: line.descripcion.trim() || null,
    unidad: p.unidad,
    marca_auto: p.marca_auto,
    precio_venta_lista_bs: pickNum(line.precioVentaRefBs, strNum(p.precio_venta_lista_bs)),
    precio_venta_lista_usd: pickNum(line.precioVentaRefUsd, strNum(p.precio_venta_lista_usd)),
    porcentaje_utilidad: pickNum(line.porcentajeUtilidad, strNum(p.porcentaje_utilidad)),
    punto_tope: pickNum(line.puntoTope, strNum(p.punto_tope)),
    estado: p.estado,
  };
}

type LineaCalculada = {
  line: LineaIngresoInput;
  precioUnitUsd: number;
  subtotalBs: number;
  subtotalUsd: number;
  montoFleteBs: number;
  totalBs: number;
  totalUsd: number;
  patch: ProductoUpdateInput | null;
};

export type IngresoCompraResult =
  | { ok: true; compraId: number }
  | { ok: false; message: string };

let comprasEstadoListo = false;

async function ensureComprasEstadoEnum(): Promise<void> {
  if (comprasEstadoListo) return;
  try {
    await pool.execute(
      `ALTER TABLE compras MODIFY COLUMN estado ENUM('pendiente','confirmada','rechazada') NOT NULL DEFAULT 'pendiente'`
    );
  } catch (err: unknown) {
    const e = err as { errno?: number; code?: string };
    if (e.errno !== 1054 && e.errno !== 1265 && e.code !== "ER_DUP_FIELDNAME") {
      console.error(err);
    }
  }
  comprasEstadoListo = true;
}

async function aplicarStockCompra(
  conn: Awaited<ReturnType<typeof pool.getConnection>>,
  compraId: number,
  sucursalId: number,
  usuarioId: number
): Promise<void> {
  const [lineas] = await conn.query<RowDataPacket[]>(
    `SELECT id, producto_id, cantidad,
            precio_compra_unitario_bs, precio_compra_unitario_usd,
            total_linea_bs, total_linea_usd
     FROM compra_detalle WHERE compra_id = ? ORDER BY id ASC`,
    [compraId]
  );

  for (const row of lineas) {
    const detalleId = Number(row.id);
    const productoId = Number(row.producto_id);
    const cant = Math.trunc(Number(row.cantidad));
    if (cant < 1) continue;

    const precioUnitBs = Number(row.precio_compra_unitario_bs ?? 0);
    const precioUnitUsd = Number(row.precio_compra_unitario_usd ?? 0);
    const totalBs = Number(row.total_linea_bs ?? 0);
    const totalUsd = Number(row.total_linea_usd ?? 0);
    /** Costo de lote = precio compra unitario cargado en el ingreso; si falta, deriva del total línea. */
    const costoUnitBs =
      Number.isFinite(precioUnitBs) && precioUnitBs >= 0
        ? round2(precioUnitBs)
        : round2(totalBs / cant);
    const costoUnitUsd =
      Number.isFinite(precioUnitUsd) && precioUnitUsd >= 0
        ? round4(precioUnitUsd)
        : round4(totalUsd / cant);

    await conn.execute(
      `INSERT INTO lotes (
        producto_id, compra_detalle_id, sucursal_id,
        cantidad_inicial, stock_restante, costo_unitario_bs, costo_unitario_usd, fecha_ingreso, agotado
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), 0)`,
      [productoId, detalleId, sucursalId, cant, cant, costoUnitBs, costoUnitUsd]
    );

    /** Todo el stock restante del producto (todas las sucursales) pasa al nuevo precio de compra. */
    await conn.execute(
      `UPDATE lotes
       SET costo_unitario_bs = ?, costo_unitario_usd = ?
       WHERE producto_id = ?
         AND stock_restante > 0`,
      [costoUnitBs, costoUnitUsd, productoId]
    );

    await conn.execute(
      `INSERT INTO inventario (producto_id, sucursal_id, stock, actualizado_en)
       VALUES (?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE stock = stock + VALUES(stock), actualizado_en = NOW()`,
      [productoId, sucursalId, cant]
    );

    await conn.execute(
      `INSERT INTO movimientos_inventario (
        producto_id, sucursal_id, tipo, cantidad, referencia_tipo, referencia_id, usuario_id, nota, fecha
      ) VALUES (?, ?, 'entrada', ?, 'compra', ?, ?, ?, NOW())`,
      [productoId, sucursalId, cant, compraId, usuarioId, `Compra #${compraId}`]
    );
  }
}

export async function registrarIngresoCompra(input: IngresoCompraInput): Promise<IngresoCompraResult> {
  await ensureComprasEstadoEnum();
  const tc = input.tipoCambioSnapshot;
  if (!Number.isFinite(tc) || tc <= 0) {
    return { ok: false, message: "Tipo de cambio inválido." };
  }

  const suc = await getSucursal(input.sucursalId);
  if (!suc || suc.estado !== "activo") {
    return { ok: false, message: "Sucursal inválida o inactiva." };
  }

  const prov = await getProveedorActivo(input.proveedorId);
  if (!prov) {
    return { ok: false, message: "Proveedor inválido o inactivo." };
  }

  if (!input.lineas.length) {
    return { ok: false, message: "Agregá al menos un ítem." };
  }

  const calculadas: LineaCalculada[] = [];
  let sumSubBs = 0;
  let sumSubUsd = 0;
  let sumFleteBs = 0;

  const pctFlete = Math.max(0, Number(input.pctFlete) || 0);

  for (const line of input.lineas) {
    if (!Number.isFinite(line.productoId) || line.productoId < 1) {
      return { ok: false, message: "Ítem con producto inválido." };
    }
    const cant = Math.trunc(line.cantidad);
    if (cant < 1) {
      return { ok: false, message: "La cantidad debe ser al menos 1 en cada ítem." };
    }
    const pUnitBs = round2(line.precioCompraUnitBs);
    if (!Number.isFinite(pUnitBs) || pUnitBs < 0) {
      return { ok: false, message: "Precio de compra inválido." };
    }
    const baseUsd =
      line.precioCompraUnitUsd !== null && Number.isFinite(line.precioCompraUnitUsd)
        ? round4(line.precioCompraUnitUsd)
        : round4(pUnitBs / tc);
    const baseBs = round2(baseUsd * tc);
    const landedUsd = costoConFleteUsd(baseUsd, pctFlete);
    const landedBs = round2(landedUsd * tc);

    const subUsd = round4(cant * baseUsd);
    const subBs = round2(subUsd * tc);
    const montoFleteUsd = round4(cant * baseUsd * (pctFlete / 100));
    const montoFleteBs = round2(montoFleteUsd * tc);
    const totalUsd = round4(cant * landedUsd);
    const totalBs = round2(totalUsd * tc);

    sumSubBs = round2(sumSubBs + subBs);
    sumSubUsd = round4(sumSubUsd + subUsd);
    sumFleteBs = round2(sumFleteBs + montoFleteBs);

    calculadas.push({
      line,
      precioUnitUsd: baseUsd,
      subtotalBs: subBs,
      subtotalUsd: subUsd,
      montoFleteBs,
      totalBs,
      totalUsd,
      patch: null,
    });
  }

  sumSubBs = round2(sumSubBs);
  sumSubUsd = round4(sumSubUsd);
  const fleteTotal = round2(sumFleteBs);
  const totalBs = round2(calculadas.reduce((s, c) => s + c.totalBs, 0));
  const totalUsd = round4(calculadas.reduce((s, c) => s + c.totalUsd, 0));

  /** Si el mismo producto va en más de una línea, no pisamos `productos` (lista/QR/etc.): cada línea queda en detalle y lotes. */
  const lineasPorProducto = new Map<number, number>();
  for (const line of input.lineas) {
    lineasPorProducto.set(line.productoId, (lineasPorProducto.get(line.productoId) ?? 0) + 1);
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const catalogoYaAplicado = new Set<number>();

    for (const c of calculadas) {
      const p = await getProducto(c.line.productoId);
      if (!p || p.estado !== "activo") {
        await conn.rollback();
        return { ok: false, message: `Producto #${c.line.productoId} no existe o está inactivo.` };
      }
      const patch = buildProductoPatch(p, c.line);
      c.patch = patch;

      const pid = c.line.productoId;
      const repetidoEnEstaCompra = (lineasPorProducto.get(pid) ?? 0) > 1;
      if (repetidoEnEstaCompra) {
        continue;
      }
      if (!catalogoYaAplicado.has(pid)) {
        catalogoYaAplicado.add(pid);
        await updateProductoWithConnection(conn, pid, patch);
        if (c.line.reemplazarImagenes) {
          await replaceProductoImagenesWithConnection(conn, pid, c.line.imagenesUrls);
        }
      }
    }

    const [compraRes] = await conn.execute<ResultSetHeader>(
      `INSERT INTO compras (
        numero_documento, proveedor_id, usuario_id, sucursal_id, tipo_pago,
        tipo_cambio_id, tipo_cambio_snapshot, precio_flete_total_bs,
        subtotal_bs, subtotal_usd, total_bs, total_usd, observaciones, estado, fecha
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', NOW())`,
      [
        input.numeroDocumento?.trim() || null,
        input.proveedorId,
        input.usuarioId,
        input.sucursalId,
        input.tipoPago,
        input.tipoCambioId,
        tc,
        fleteTotal,
        sumSubBs,
        sumSubUsd,
        totalBs,
        totalUsd,
        input.observaciones?.trim() || null,
      ]
    );
    const compraId = compraRes.insertId;

    for (const c of calculadas) {
      const line = c.line;
      const cant = Math.trunc(line.cantidad);
      const patch = c.patch!;
      await conn.execute<ResultSetHeader>(
        `INSERT INTO compra_detalle (
          compra_id, producto_id, cantidad,
          precio_compra_unitario_bs, precio_compra_unitario_usd,
          precio_venta_referencia_bs, precio_venta_referencia_usd,
          porcentaje_utilidad, punto_tope, monto_flete_prorrateado_bs,
          subtotal_linea_bs, subtotal_linea_usd, total_linea_bs, total_linea_usd
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          compraId,
          line.productoId,
          cant,
          round2(line.precioCompraUnitBs),
          c.precioUnitUsd,
          patch.precio_venta_lista_bs,
          patch.precio_venta_lista_usd,
          patch.porcentaje_utilidad,
          patch.punto_tope,
          c.montoFleteBs,
          c.subtotalBs,
          c.subtotalUsd,
          c.totalBs,
          c.totalUsd,
        ]
      );
    }

    await conn.commit();
    return { ok: true, compraId };
  } catch (e) {
    await conn.rollback();
    console.error(e);
    return { ok: false, message: "No se pudo registrar la compra (error de base de datos)." };
  } finally {
    conn.release();
  }
}

export async function confirmarCompraPendiente(
  compraId: number,
  usuarioId: number
): Promise<IngresoCompraResult> {
  if (!Number.isFinite(compraId) || compraId < 1) {
    return { ok: false, message: "Compra inválida." };
  }
  await ensureComprasEstadoEnum();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT id, sucursal_id, usuario_id, estado FROM compras WHERE id = ? FOR UPDATE`,
      [compraId]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return { ok: false, message: "La compra no existe." };
    }
    const c = rows[0] as RowDataPacket;
    const estado = String(c.estado ?? "");
    if (estado === "confirmada") {
      await conn.rollback();
      return { ok: false, message: "Esta compra ya está confirmada." };
    }
    if (estado === "rechazada") {
      await conn.rollback();
      return { ok: false, message: "Esta compra fue rechazada." };
    }
    if (estado !== "pendiente") {
      await conn.rollback();
      return { ok: false, message: "La compra no está pendiente." };
    }

    const sucursalId = Number(c.sucursal_id);
    const usuarioMov = Number.isFinite(usuarioId) && usuarioId > 0 ? usuarioId : Number(c.usuario_id);
    await aplicarStockCompra(conn, compraId, sucursalId, usuarioMov);
    await conn.execute(`UPDATE compras SET estado = 'confirmada' WHERE id = ? AND estado = 'pendiente'`, [
      compraId,
    ]);
    await conn.commit();
    return { ok: true, compraId };
  } catch (e) {
    await conn.rollback();
    console.error(e);
    return { ok: false, message: "No se pudo confirmar la compra." };
  } finally {
    conn.release();
  }
}

export async function rechazarCompraPendiente(compraId: number): Promise<IngresoCompraResult> {
  if (!Number.isFinite(compraId) || compraId < 1) {
    return { ok: false, message: "Compra inválida." };
  }
  await ensureComprasEstadoEnum();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT id, estado FROM compras WHERE id = ? FOR UPDATE`,
      [compraId]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return { ok: false, message: "La compra no existe." };
    }
    const estado = String((rows[0] as RowDataPacket).estado ?? "");
    if (estado === "confirmada") {
      await conn.rollback();
      return { ok: false, message: "No se puede rechazar una compra ya confirmada." };
    }
    if (estado === "rechazada") {
      await conn.rollback();
      return { ok: false, message: "Esta compra ya fue rechazada." };
    }
    if (estado !== "pendiente") {
      await conn.rollback();
      return { ok: false, message: "La compra no está pendiente." };
    }
    await conn.execute(`UPDATE compras SET estado = 'rechazada' WHERE id = ? AND estado = 'pendiente'`, [
      compraId,
    ]);
    await conn.commit();
    return { ok: true, compraId };
  } catch (e) {
    await conn.rollback();
    console.error(e);
    return { ok: false, message: "No se pudo rechazar la compra." };
  } finally {
    conn.release();
  }
}
