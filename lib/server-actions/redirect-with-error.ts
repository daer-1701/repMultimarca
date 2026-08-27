import { redirect } from "next/navigation";

/** Redirige a una ruta admin con mensaje de error en query string. */
export function redirectWithError(msg: string, path: string): never {
  redirect(`${path}?error=${encodeURIComponent(msg)}`);
}
