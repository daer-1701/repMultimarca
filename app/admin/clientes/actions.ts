"use server";

import { getAdminSession } from "@/lib/auth/admin-session";
import * as repo from "@/lib/data/clientes";
import { redirectWithError } from "@/lib/server-actions/redirect-with-error";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function createClienteAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const nombre = String(formData.get("nombre") ?? "").trim();
  const telefono = String(formData.get("telefono") ?? "").trim() || null;
  const carnet_identidad = String(formData.get("carnet_identidad") ?? "").trim() || null;
  const direccion = String(formData.get("direccion") ?? "").trim() || null;
  const activo = String(formData.get("activo") ?? "1") === "1";

  if (!nombre) {
    redirectWithError("El nombre es obligatorio.", "/admin/clientes/nueva");
  }

  await repo.insertCliente({ nombre, telefono, carnet_identidad, direccion, activo });
  revalidatePath("/admin/clientes");
  redirect("/admin/clientes");
}

export async function updateClienteAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const id = Number(formData.get("id"));
  if (!Number.isFinite(id) || id <= 0) {
    redirectWithError("ID inválido.", "/admin/clientes");
  }

  const nombre = String(formData.get("nombre") ?? "").trim();
  const telefono = String(formData.get("telefono") ?? "").trim() || null;
  const carnet_identidad = String(formData.get("carnet_identidad") ?? "").trim() || null;
  const direccion = String(formData.get("direccion") ?? "").trim() || null;
  const activo = String(formData.get("activo") ?? "1") === "1";

  if (!nombre) {
    redirectWithError("El nombre es obligatorio.", `/admin/clientes/${id}`);
  }

  const existing = await repo.getCliente(id);
  if (!existing) {
    redirectWithError("Cliente no encontrado.", "/admin/clientes");
  }

  await repo.updateCliente(id, { nombre, telefono, carnet_identidad, direccion, activo });
  revalidatePath("/admin/clientes");
  revalidatePath(`/admin/clientes/${id}`);
  redirect("/admin/clientes");
}
