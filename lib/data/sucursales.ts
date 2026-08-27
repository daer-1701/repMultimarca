import "server-only";

import { pool } from "@/lib/db";
import type { RowDataPacket, ResultSetHeader } from "mysql2";

export type SucursalRow = {
  id: number;
  nombre: string;
  direccion: string | null;
  telefono: string | null;
  estado: "activo" | "inactivo";
};

export async function listSucursales(): Promise<SucursalRow[]> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, nombre, direccion, telefono, estado
     FROM sucursales
     ORDER BY nombre ASC`
  );
  return rows as SucursalRow[];
}

export async function getSucursal(id: number): Promise<SucursalRow | null> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, nombre, direccion, telefono, estado FROM sucursales WHERE id = ? LIMIT 1`,
    [id]
  );
  const r = rows[0] as SucursalRow | undefined;
  return r ?? null;
}

export async function insertSucursal(input: {
  nombre: string;
  direccion: string | null;
  telefono: string | null;
  estado: "activo" | "inactivo";
}): Promise<number> {
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO sucursales (nombre, direccion, telefono, estado)
     VALUES (?, ?, ?, ?)`,
    [input.nombre, input.direccion, input.telefono, input.estado]
  );
  return res.insertId;
}

export async function countSucursales(): Promise<number> {
  const [rows] = await pool.execute<RowDataPacket[]>(`SELECT COUNT(*) AS c FROM sucursales`);
  return Number((rows[0] as { c: number }).c);
}

export async function countUsuariosEnSucursal(sucursalId: number): Promise<number> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS c FROM usuarios WHERE sucursal_id = ?`,
    [sucursalId]
  );
  return Number((rows[0] as { c: number }).c);
}

export type DeleteSucursalResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "last" | "users" | "in_use" };

export async function deleteSucursal(id: number): Promise<DeleteSucursalResult> {
  const existing = await getSucursal(id);
  if (!existing) return { ok: false, reason: "not_found" };

  const total = await countSucursales();
  if (total <= 1) return { ok: false, reason: "last" };

  const users = await countUsuariosEnSucursal(id);
  if (users > 0) return { ok: false, reason: "users" };

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(`DELETE FROM inventario WHERE sucursal_id = ?`, [id]);
    const [res] = await conn.execute<ResultSetHeader>(`DELETE FROM sucursales WHERE id = ?`, [id]);
    if (res.affectedRows < 1) {
      await conn.rollback();
      return { ok: false, reason: "not_found" };
    }
    await conn.commit();
    return { ok: true };
  } catch (e: unknown) {
    await conn.rollback();
    const err = e as { errno?: number; code?: string };
    if (err.errno === 1451 || err.code === "ER_ROW_IS_REFERENCED_2" || err.code === "ER_ROW_IS_REFERENCED") {
      return { ok: false, reason: "in_use" };
    }
    throw e;
  } finally {
    conn.release();
  }
}

export async function updateSucursal(
  id: number,
  input: {
    nombre: string;
    direccion: string | null;
    telefono: string | null;
    estado: "activo" | "inactivo";
  }
): Promise<void> {
  await pool.execute(
    `UPDATE sucursales SET nombre = ?, direccion = ?, telefono = ?, estado = ? WHERE id = ?`,
    [input.nombre, input.direccion, input.telefono, input.estado, id]
  );
}
