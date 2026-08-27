"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

function storageKey(basePath: string): string {
  return `repuestos.catalogo-filtros.v1:${basePath}`;
}

export function CatalogoFiltrosPersist({ basePath }: { basePath: string }) {
  const router = useRouter();

  useEffect(() => {
    const key = storageKey(basePath);
    const search = window.location.search;
    if (search && search !== "?") {
      try {
        localStorage.setItem(key, search);
      } catch {
        /* ignore */
      }
      return;
    }
    let saved = "";
    try {
      saved = localStorage.getItem(key) ?? "";
    } catch {
      saved = "";
    }
    if (saved && saved !== "?" && saved.startsWith("?")) {
      router.replace(`${basePath}${saved}`);
    }
  }, [basePath, router]);

  return null;
}

export function CatalogoFiltrosLimpiar({
  basePath,
  className,
}: {
  basePath: string;
  className?: string;
}) {
  return (
    <Link
      href={basePath}
      className={className}
      onClick={() => {
        try {
          localStorage.removeItem(storageKey(basePath));
        } catch {
          /* ignore */
        }
      }}
    >
      Limpiar
    </Link>
  );
}
