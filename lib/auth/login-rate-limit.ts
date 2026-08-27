import "server-only";

/**
 * Límite de intentos de login en memoria (por instancia).
 * En serverless multi-instancia es best-effort; igual frena fuerza bruta típica.
 */
type Bucket = {
  fails: number;
  windowStartedAt: number;
  lockedUntil: number;
};

const buckets = new Map<string, Bucket>();

const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;

function prune(now: number) {
  if (buckets.size < 500) return;
  for (const [k, b] of buckets) {
    if (b.lockedUntil < now && now - b.windowStartedAt > WINDOW_MS) {
      buckets.delete(k);
    }
  }
}

export function loginRateLimitKey(ip: string, username: string): string {
  const u = username.trim().toLowerCase();
  const ipNorm = ip.trim();
  // Detrás de nginx sin X-Forwarded-For, no agrupar todos en "unknown:user"
  // (bloqueaba la cuenta entera). Rate-limitar por usuario alcanza.
  if (!ipNorm || ipNorm === "unknown") return `user:${u}`;
  return `${ipNorm}:${u}`;
}

export type RateLimitOk = { ok: true };
export type RateLimitBlocked = { ok: false; retryAfterSec: number };

export function checkLoginRateLimit(key: string): RateLimitOk | RateLimitBlocked {
  const now = Date.now();
  prune(now);
  const b = buckets.get(key);
  if (!b) return { ok: true };
  if (b.lockedUntil > now) {
    return { ok: false, retryAfterSec: Math.ceil((b.lockedUntil - now) / 1000) };
  }
  if (now - b.windowStartedAt > WINDOW_MS) {
    buckets.delete(key);
    return { ok: true };
  }
  return { ok: true };
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  prune(now);
  let b = buckets.get(key);
  if (!b || now - b.windowStartedAt > WINDOW_MS) {
    b = { fails: 0, windowStartedAt: now, lockedUntil: 0 };
  }
  b.fails += 1;
  if (b.fails >= MAX_FAILS) {
    b.lockedUntil = now + LOCK_MS;
    b.fails = 0;
    b.windowStartedAt = now;
  }
  buckets.set(key, b);
}

export function clearLoginRateLimit(key: string): void {
  buckets.delete(key);
}
