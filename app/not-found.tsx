import { SystemBrandLogo } from "@/app/_components/system-brand-logo";
import { ArrowLeft, Home } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Página no encontrada — Repuestos",
  description: "La ruta solicitada no existe en el sistema.",
};

export default function NotFound() {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden text-slate-100">
      <div
        className="absolute inset-0 min-h-dvh bg-gradient-to-br from-[#1e293b] via-[#1c2540] to-[#1a2f32]"
        aria-hidden
      />
      <div
        className="absolute inset-0 min-h-dvh bg-[radial-gradient(ellipse_100%_70%_at_0%_-10%,rgba(244,63,94,0.14),transparent_55%)]"
        aria-hidden
      />
      <div
        className="absolute inset-0 min-h-dvh bg-[radial-gradient(ellipse_85%_65%_at_100%_110%,rgba(16,185,129,0.18),transparent_50%)]"
        aria-hidden
      />

      <main className="relative z-10 flex min-h-dvh flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-md text-center">
          <SystemBrandLogo variant="loginHero" className="mb-8 drop-shadow-md" />

          <p className="font-mono text-6xl font-bold tabular-nums tracking-tight text-white sm:text-7xl">
            404
          </p>
          <h1 className="mt-3 text-xl font-semibold text-white sm:text-2xl">Página no encontrada</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            La dirección que buscás no existe, fue movida o no tenés acceso a ese recurso.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-950/40 hover:bg-emerald-500"
            >
              <Home className="h-4 w-4" aria-hidden />
              Ir al inicio de sesión
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Volver al inicio
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
