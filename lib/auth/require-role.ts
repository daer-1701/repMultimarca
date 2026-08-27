import "server-only";

import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth/admin-session";
import { ROLE_HOME_PATHS } from "@/lib/auth/role-routes";
import { getSession, type SessionUser } from "@/lib/auth/session-cookie";

async function requireRole(allowed: readonly number[]): Promise<SessionUser> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (!allowed.includes(session.rolId)) {
    redirect(ROLE_HOME_PATHS[session.rolId] ?? "/login");
  }
  return session;
}

/** Admin: exige JWT + usuario activo con rol 1 en BD. */
export async function requireAdmin(): Promise<SessionUser> {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireCashier(): Promise<SessionUser> {
  return requireRole([2]);
}

export async function requireSeller(): Promise<SessionUser> {
  return requireRole([3]);
}
