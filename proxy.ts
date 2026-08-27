import { NextRequest, NextResponse } from "next/server";
import { ROLE_HOME_PATHS } from "@/lib/auth/role-routes";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session-token";

function requiredRoleForPath(pathname: string): number | null {
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) return 1;
  if (pathname.startsWith("/cajero") || pathname.startsWith("/api/cajero")) return 2;
  if (pathname.startsWith("/vendedor") || pathname.startsWith("/api/vendedor")) return 3;
  return null;
}

function isLoginPath(pathname: string): boolean {
  return pathname === "/login" || pathname === "/";
}

/** Mitiga CSRF básico en APIs mutantes: Origin debe coincidir con Host. */
function originAllowed(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }
  const origin = req.headers.get("origin");
  if (!origin) {
    // fetch same-origin / algunos clientes no mandan Origin
    return true;
  }
  const host = req.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const roleNeeded = requiredRoleForPath(pathname);
  const isApi = pathname.startsWith("/api/");

  if (isApi && !originAllowed(req)) {
    return NextResponse.json({ error: "Origen no permitido." }, { status: 403 });
  }

  let session: Awaited<ReturnType<typeof verifySessionToken>> = null;
  const raw = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (raw) {
    try {
      session = await verifySessionToken(raw);
    } catch {
      session = null;
    }
  }

  if (isLoginPath(pathname)) {
    if (session) {
      const home = ROLE_HOME_PATHS[session.rolId] ?? "/login";
      return NextResponse.redirect(new URL(home, req.url));
    }
    return NextResponse.next();
  }

  if (roleNeeded == null) {
    return NextResponse.next();
  }

  if (!session) {
    if (isApi) {
      return NextResponse.json({ error: "No autenticado." }, { status: 401 });
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (session.rolId !== roleNeeded) {
    if (isApi) {
      return NextResponse.json({ error: "Sin permiso para este recurso." }, { status: 403 });
    }
    const home = ROLE_HOME_PATHS[session.rolId] ?? "/login";
    return NextResponse.redirect(new URL(home, req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
      Protege paneles y APIs; excluye estáticos y assets públicos.
    */
    "/((?!_next/static|_next/image|favicon.ico|brand/|uploads/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt)$).*)",
  ],
};
