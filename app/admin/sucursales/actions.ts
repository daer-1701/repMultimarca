"use server";

import { getAdminSession } from "@/lib/auth/admin-session";
import * as repo from "@/lib/data/sucursales";
import { redirectWithError } from "@/lib/server-actions/redirect-with-error";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function createSucursalAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const nombre = String(formData.get("nombre") ?? "").trim();
  const direccion = String(formData.get("direccion") ?? "").trim() || null;
  const telefono = String(formData.get("telefono") ?? "").trim() || null;
  const estado = String(formData.get("estado") ?? "activo");

  if (!nombre) {
    redirectWithError("El nombre es obligatorio.", "/admin/sucursales/nueva");
  }
  if (estado !== "activo" && estado !== "inactivo") {
    redirectWithError("Estado inválido.", "/admin/sucursales/nueva");
  }

  await repo.insertSucursal({
    nombre,
    direccion,
    telefono,
    estado: estado as "activo" | "inactivo",
  });
  revalidatePath("/admin/sucursales");
  redirect("/admin/sucursales");
}

export async function updateSucursalAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const id = Number(formData.get("id"));
  if (!Number.isFinite(id) || id <= 0) {
    redirectWithError("ID inválido.", "/admin/sucursales");
  }

  const nombre = String(formData.get("nombre") ?? "").trim();
  const direccion = String(formData.get("direccion") ?? "").trim() || null;
  const telefono = String(formData.get("telefono") ?? "").trim() || null;
  const estado = String(formData.get("estado") ?? "activo");

  if (!nombre) {
    redirectWithError("El nombre es obligatorio.", `/admin/sucursales/${id}`);
  }
  if (estado !== "activo" && estado !== "inactivo") {
    redirectWithError("Estado inválido.", `/admin/sucursales/${id}`);
  }

  const existing = await repo.getSucursal(id);
  if (!existing) {
    redirectWithError("Sucursal no encontrada.", "/admin/sucursales");
  }

  await repo.updateSucursal(id, {
    nombre,
    direccion,
    telefono,
    estado: estado as "activo" | "inactivo",
  });
  revalidatePath("/admin/sucursales");
  revalidatePath(`/admin/sucursales/${id}`);
  redirect("/admin/sucursales");
}

export async function deleteSucursalAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const id = Number(formData.get("id"));
  if (!Number.isFinite(id) || id <= 0) {
    redirectWithError("Sucursal inválida.", "/admin/sucursales");
  }

  const result = await repo.deleteSucursal(id);
  if (!result.ok) {
    if (result.reason === "last") {
      redirectWithError("No se puede eliminar la única sucursal. Creá otra antes de borrar esta.", "/admin/sucursales");
    }
    if (result.reason === "users") {
      redirectWithError(
        "Hay usuarios asignados a esta sucursal. Cambiales la sucursal o desasignalos y volvé a intentar.",
        `/admin/sucursales/${id}`
      );
    }
    if (result.reason === "in_use") {
      redirectWithError(
        "No se puede eliminar: la sucursal tiene ventas, compras u otros registros.",
        `/admin/sucursales/${id}`
      );
    }
    redirectWithError("Sucursal no encontrada.", "/admin/sucursales");
  }

  revalidatePath("/admin/sucursales");
  redirect("/admin/sucursales");
}
