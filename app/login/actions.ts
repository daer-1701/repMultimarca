"use server";

import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  loginRateLimitKey,
  recordLoginFailure,
} from "@/lib/auth/login-rate-limit";
import { authenticateUsuario, ROLE_HOME_PATHS } from "@/lib/auth/login-user";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export type LoginState = { error: string } | null;

function clientIpFromHeaders(h: Headers): string {
  const fwd = h.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return h.get("x-real-ip")?.trim() || "unknown";
}

export async function login(
  _prev: LoginState,
  formData: FormData
): Promise<LoginState> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!username || !password) {
    return { error: "Ingresá usuario y contraseña." };
  }

  const h = await headers();
  const rateKey = loginRateLimitKey(clientIpFromHeaders(h), username);
  const limited = checkLoginRateLimit(rateKey);
  if (!limited.ok) {
    const mins = Math.max(1, Math.ceil(limited.retryAfterSec / 60));
    return {
      error: `Demasiados intentos fallidos. Esperá ${mins} minuto${mins === 1 ? "" : "s"} e intentá de nuevo.`,
    };
  }

  const result = await authenticateUsuario(username, password);

  if (!result.ok) {
    if (
      result.reason === "invalid_credentials" ||
      result.reason === "inactive" ||
      result.reason === "unknown_role"
    ) {
      recordLoginFailure(rateKey);
    }
    switch (result.reason) {
      case "inactive":
        return { error: "Esta cuenta está desactivada." };
      case "unknown_role":
        return { error: "Tu rol no tiene panel asignado. Contactá al administrador." };
      case "db_error":
        return { error: "No se pudo conectar con la base de datos. Intentá de nuevo." };
      default:
        return { error: "Usuario o contraseña incorrectos." };
    }
  }

  clearLoginRateLimit(rateKey);

  try {
    await setSessionCookie(result.user);
  } catch (e) {
    if (e instanceof Error && e.message.includes("AUTH_SECRET")) {
      return { error: "Falta configurar AUTH_SECRET en el servidor." };
    }
    throw e;
  }

  redirect(ROLE_HOME_PATHS[result.user.rol_id]);
}
