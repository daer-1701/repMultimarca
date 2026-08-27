import { SignJWT, jwtVerify } from "jose";

/** Cookie de sesión (compartida entre Node y proxy). */
export const SESSION_COOKIE_NAME = "repuestos_session";

export type SessionClaims = {
  userId: number;
  username: string;
  rolId: number;
};

export function getAuthSecretKey(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    throw new Error(
      "AUTH_SECRET debe tener al menos 16 caracteres. Definilo en .env.local."
    );
  }
  return new TextEncoder().encode(s);
}

export async function createSessionToken(user: {
  id: number;
  username: string;
  rol_id: number;
}): Promise<string> {
  return new SignJWT({
    sub: String(user.id),
    username: user.username,
    rol: user.rol_id,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(getAuthSecretKey());
}

export async function verifySessionToken(raw: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(raw, getAuthSecretKey());
    const userId = Number(payload.sub);
    const rolId = Number(payload.rol);
    const username = String(payload.username ?? "");
    if (!Number.isFinite(userId) || !Number.isFinite(rolId) || userId < 1) {
      return null;
    }
    return { userId, username, rolId };
  } catch {
    return null;
  }
}
