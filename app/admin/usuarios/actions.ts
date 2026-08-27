"use server";

import { getAdminSession } from "@/lib/auth/admin-session";
import * as repo from "@/lib/data/usuarios";
import { redirectWithError } from "@/lib/server-actions/redirect-with-error";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function createUsuarioAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const nombre_completo = String(formData.get("nombre_completo") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const rol_id = Number(formData.get("rol_id"));
  const sucursalRaw = String(formData.get("sucursal_id") ?? "").trim();
  const sucursal_id = sucursalRaw === "" ? null : Number(sucursalRaw);
  const activo = String(formData.get("activo") ?? "1") === "1";

  if (!nombre_completo || !username || !password) {
    redirectWithError("Completá nombre, usuario y contraseña.", "/admin/usuarios/nueva");
  }
  if (password.length < 6) {
    redirectWithError("La contraseña debe tener al menos 6 caracteres.", "/admin/usuarios/nueva");
  }
  if (![1, 2, 3].includes(rol_id)) {
    redirectWithError("Rol inválido.", "/admin/usuarios/nueva");
  }
  if (rol_id === 1 && sucursal_id !== null) {
    redirectWithError("El administrador no debe tener sucursal asignada.", "/admin/usuarios/nueva");
  }
  if (rol_id !== 1 && (!Number.isFinite(sucursal_id) || sucursal_id === null || sucursal_id <= 0)) {
    redirectWithError("Cajero y vendedor requieren sucursal.", "/admin/usuarios/nueva");
  }

  const dup = await repo.countUsername(username);
  if (dup > 0) {
    redirectWithError("Ese nombre de usuario ya existe.", "/admin/usuarios/nueva");
  }

  const password_hash = bcrypt.hashSync(password, 12);
  await repo.insertUsuario({
    nombre_completo,
    username,
    password_hash,
    rol_id,
    sucursal_id: rol_id === 1 ? null : sucursal_id,
    activo,
  });
  revalidatePath("/admin/usuarios");
  redirect("/admin/usuarios");
}

export async function updateUsuarioAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const id = Number(formData.get("id"));
  if (!Number.isFinite(id) || id <= 0) {
    redirectWithError("ID inválido.", "/admin/usuarios");
  }

  const nombre_completo = String(formData.get("nombre_completo") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "").trim();
  const rol_id = Number(formData.get("rol_id"));
  const sucursalRaw = String(formData.get("sucursal_id") ?? "").trim();
  const sucursal_id = sucursalRaw === "" ? null : Number(sucursalRaw);
  const activo = String(formData.get("activo") ?? "1") === "1";

  if (!nombre_completo || !username) {
    redirectWithError("Nombre y usuario son obligatorios.", `/admin/usuarios/${id}`);
  }
  if (![1, 2, 3].includes(rol_id)) {
    redirectWithError("Rol inválido.", `/admin/usuarios/${id}`);
  }
  if (rol_id === 1 && sucursal_id !== null) {
    redirectWithError("El administrador no debe tener sucursal asignada.", `/admin/usuarios/${id}`);
  }
  if (rol_id !== 1 && (!Number.isFinite(sucursal_id) || sucursal_id === null || sucursal_id <= 0)) {
    redirectWithError("Cajero y vendedor requieren sucursal.", `/admin/usuarios/${id}`);
  }

  const dup = await repo.countUsername(username, id);
  if (dup > 0) {
    redirectWithError("Ese nombre de usuario ya está en uso.", `/admin/usuarios/${id}`);
  }

  const existing = await repo.getUsuario(id);
  if (!existing) {
    redirectWithError("Usuario no encontrado.", "/admin/usuarios");
  }

  if (password && password.length < 6) {
    redirectWithError("La contraseña debe tener al menos 6 caracteres.", `/admin/usuarios/${id}`);
  }

  await repo.updateUsuario(id, {
    nombre_completo,
    username,
    password_hash: password ? bcrypt.hashSync(password, 12) : undefined,
    rol_id,
    sucursal_id: rol_id === 1 ? null : sucursal_id,
    activo,
  });
  revalidatePath("/admin/usuarios");
  revalidatePath(`/admin/usuarios/${id}`);
  redirect("/admin/usuarios");
}

export async function setUsuarioActivoAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const id = Number(formData.get("id"));
  const activoRaw = String(formData.get("activo") ?? "").trim();
  const activo = activoRaw === "1";

  if (!Number.isFinite(id) || id <= 0) {
    redirect(`/admin/usuarios?error=${encodeURIComponent("Usuario inválido.")}`);
  }
  if (activoRaw !== "0" && activoRaw !== "1") {
    redirect(`/admin/usuarios?error=${encodeURIComponent("Estado inválido.")}`);
  }

  if (!activo && id === admin.userId) {
    redirect(
      `/admin/usuarios?error=${encodeURIComponent("No podés desactivarte a vos mismo.")}`
    );
  }

  const existing = await repo.getUsuario(id);
  if (!existing) {
    redirect(`/admin/usuarios?error=${encodeURIComponent("Usuario no encontrado.")}`);
  }

  await repo.updateUsuarioActivo(id, activo);
  revalidatePath("/admin/usuarios");
  revalidatePath(`/admin/usuarios/${id}`);
  redirect("/admin/usuarios");
}

export async function deleteUsuarioAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const id = Number(formData.get("id"));
  if (!Number.isFinite(id) || id <= 0) {
    redirect(`/admin/usuarios?error=${encodeURIComponent("Usuario inválido.")}`);
  }
  if (id === admin.userId) {
    redirect(`/admin/usuarios?error=${encodeURIComponent("No podés eliminarte a vos mismo.")}`);
  }

  const existing = await repo.getUsuario(id);
  if (!existing) {
    redirect(`/admin/usuarios?error=${encodeURIComponent("Usuario no encontrado.")}`);
  }

  if (existing.rol_id === 1) {
    const otros = await repo.countAdmins(id);
    if (otros < 1) {
      redirect(
        `/admin/usuarios?error=${encodeURIComponent("No se puede eliminar el último administrador.")}`
      );
    }
  }

  const result = await repo.deleteUsuario(id);
  if (!result.ok) {
    if (result.reason === "in_use") {
      redirect(
        `/admin/usuarios?error=${encodeURIComponent(
          "No se puede eliminar: el usuario tiene ventas, compras u otros registros. Desactivalo para que no pueda entrar."
        )}`
      );
    }
    redirect(`/admin/usuarios?error=${encodeURIComponent("No se pudo eliminar el usuario.")}`);
  }

  revalidatePath("/admin/usuarios");
  redirect("/admin/usuarios");
}
