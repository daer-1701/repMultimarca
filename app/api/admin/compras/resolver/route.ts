import { getAdminSession } from "@/lib/auth/admin-session";
import { confirmarCompraPendiente, rechazarCompraPendiente } from "@/lib/data/compras-ingreso";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const o = body as Record<string, unknown>;
  const id = Number(o.id);
  const decision = String(o.decision ?? "").trim().toLowerCase();
  const confirmar = decision === "confirmar" || decision === "confirmada" || decision === "ok";
  const rechazar = decision === "rechazar" || decision === "rechazada" || decision === "no";
  if (!Number.isFinite(id) || id < 1 || (!confirmar && !rechazar)) {
    return NextResponse.json({ error: "Parámetros inválidos." }, { status: 400 });
  }

  const result = confirmar
    ? await confirmarCompraPendiente(id, admin.userId)
    : await rechazarCompraPendiente(id);

  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: 400 });
  }

  revalidatePath("/admin/compras");
  revalidatePath(`/admin/compras/${id}`);
  revalidatePath("/admin/importacion");
  revalidatePath("/admin/productos");
  revalidatePath("/admin/reportes");

  return NextResponse.json({ ok: true, compraId: result.compraId });
}
