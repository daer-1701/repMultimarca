"use server";

import { getAdminSession } from "@/lib/auth/admin-session";
import * as repo from "@/lib/data/productos";
import { ensureProveedorActivoPorNombre } from "@/lib/data/proveedores";
import { collectImageFilesFromFormData, saveProductoImagenUploads } from "@/lib/uploads/producto-imagen-files";
import { redirectWithError } from "@/lib/server-actions/redirect-with-error";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function strNull(formData: FormData, key: string): string | null {
  const v = str(formData, key);
  return v === "" ? null : v;
}

function numNull(formData: FormData, key: string): number | null {
  const v = str(formData, key).replace(",", ".");
  if (v === "") {
    return null;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function parseImagenes(formData: FormData): string[] {
  const raw = String(formData.get("imagenes") ?? "");
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

function parseUnidad(formData: FormData): "JGO" | "PZA" | null {
  const u = str(formData, "unidad");
  if (u === "JGO" || u === "PZA") return u;
  return null;
}

async function resolveProveedorId(formData: FormData): Promise<number | null> {
  const nombre = str(formData, "proveedor");
  if (!nombre) return null;
  const p = await ensureProveedorActivoPorNombre(nombre);
  return p?.id ?? null;
}

async function mergeImagenesUrls(formData: FormData, errorPath: string): Promise<string[]> {
  const manual = parseImagenes(formData);
  const files = collectImageFilesFromFormData(formData, "imagen_archivos");
  try {
    const uploaded = await saveProductoImagenUploads(files);
    return [...manual, ...uploaded];
  } catch (e) {
    const msg = e instanceof Error && e.message ? e.message : "No se pudieron guardar las imágenes.";
    redirectWithError(msg, errorPath);
    return [];
  }
}

export async function createProductoAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const descripcion = str(formData, "descripcion");
  const estado = str(formData, "estado") || "activo";

  if (!descripcion) {
    redirectWithError("La descripción es obligatoria.", "/admin/productos/nueva");
  }
  if (estado !== "activo" && estado !== "inactivo") {
    redirectWithError("Estado inválido.", "/admin/productos/nueva");
  }

  const { id } = await repo.insertProductoConCodigoSecuencial({
    codigo_pieza: strNull(formData, "codigo_pieza"),
    nombre: descripcion,
    especificacion: strNull(formData, "especificacion"),
    repuesto: strNull(formData, "repuesto"),
    procedencia: strNull(formData, "procedencia"),
    medida: strNull(formData, "medida"),
    descripcion,
    unidad: parseUnidad(formData),
    marca_auto: strNull(formData, "marca_auto"),
    precio_venta_lista_bs: null,
    precio_venta_lista_usd: null,
    porcentaje_utilidad: null,
    punto_tope: null,
    estado: estado as "activo" | "inactivo",
    proveedor_id: await resolveProveedorId(formData),
  });

  await repo.replaceProductoImagenes(id, await mergeImagenesUrls(formData, "/admin/productos/nueva"));
  revalidatePath("/admin/productos");
  redirect("/admin/productos");
}

export async function updateProductoAction(formData: FormData) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/login");
  }

  const id = Number(formData.get("id"));
  if (!Number.isFinite(id) || id <= 0) {
    redirectWithError("ID inválido.", "/admin/productos");
  }

  const codigo = str(formData, "codigo");
  const qr_payload = str(formData, "qr_payload") || codigo;
  const descripcion = str(formData, "descripcion");
  const estado = str(formData, "estado") || "activo";

  if (!codigo || !descripcion) {
    redirectWithError("Código y descripción son obligatorios.", `/admin/productos/${id}`);
  }
  if (estado !== "activo" && estado !== "inactivo") {
    redirectWithError("Estado inválido.", `/admin/productos/${id}`);
  }
  if ((await repo.countProductoCodigo(codigo, id)) > 0) {
    redirectWithError("Ya existe otro producto con ese código.", `/admin/productos/${id}`);
  }
  if ((await repo.countProductoQrPayload(qr_payload, id)) > 0) {
    redirectWithError("Ya existe otro producto con ese QR payload.", `/admin/productos/${id}`);
  }

  const existing = await repo.getProducto(id);
  if (!existing) {
    redirectWithError("Producto no encontrado.", "/admin/productos");
  }

  await repo.updateProducto(id, {
    codigo,
    qr_payload,
    codigo_pieza: strNull(formData, "codigo_pieza"),
    nombre: descripcion,
    especificacion: strNull(formData, "especificacion"),
    repuesto: strNull(formData, "repuesto"),
    procedencia: strNull(formData, "procedencia"),
    medida: strNull(formData, "medida"),
    descripcion,
    unidad: parseUnidad(formData),
    marca_auto: strNull(formData, "marca_auto"),
    precio_venta_lista_bs: numNull(formData, "precio_venta_lista_bs"),
    precio_venta_lista_usd: numNull(formData, "precio_venta_lista_usd"),
    porcentaje_utilidad: numNull(formData, "porcentaje_utilidad"),
    punto_tope: numNull(formData, "punto_tope"),
    estado: estado as "activo" | "inactivo",
    proveedor_id: await resolveProveedorId(formData),
  });

  const precioCompraBs = numNull(formData, "precio_compra_unitario_bs");
  const precioCompraUsd = numNull(formData, "precio_compra_unitario_usd");
  if (precioCompraBs != null || precioCompraUsd != null) {
    await repo.updateProductoCostoYPrecioCompra(id, {
      precio_compra_unitario_bs: precioCompraBs,
      precio_compra_unitario_usd: precioCompraUsd,
    });
  }

  await repo.replaceProductoImagenes(id, await mergeImagenesUrls(formData, `/admin/productos/${id}`));
  revalidatePath("/admin/productos");
  revalidatePath(`/admin/productos/${id}`);
  redirect("/admin/productos");
}
