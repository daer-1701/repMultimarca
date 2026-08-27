import "server-only";

import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  type SessionClaims,
  verifySessionToken,
} from "@/lib/auth/session-token";
import { cookies } from "next/headers";

export { SESSION_COOKIE_NAME };
export type SessionUser = SessionClaims;

export async function setSessionCookie(user: {
  id: number;
  username: string;
  rol_id: number;
}): Promise<void> {
  const token = await createSessionToken(user);
  const jar = await cookies();
  jar.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function getSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) {
    return null;
  }
  return verifySessionToken(raw);
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
