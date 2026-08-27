import "server-only";

import {
  clearSessionCookie,
  getSession,
  type SessionUser,
} from "@/lib/auth/session-cookie";
import { getUsuario } from "@/lib/data/usuarios";

/**
 * Sesión admin revalidada contra BD (activo + rol).
 * Si el JWT quedó obsoleto (usuario desactivado o cambio de rol), limpia la cookie.
 */
export async function getAdminSession(): Promise<SessionUser | null> {
  const s = await getSession();
  if (!s || s.rolId !== 1) {
    return null;
  }

  const u = await getUsuario(s.userId);
  if (!u || u.activo !== 1 || u.rol_id !== 1) {
    try {
      await clearSessionCookie();
    } catch {
      /* ignore */
    }
    return null;
  }

  return {
    userId: u.id,
    username: u.username,
    rolId: u.rol_id,
  };
}
