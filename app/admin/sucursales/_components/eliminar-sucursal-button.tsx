"use client";

import { deleteSucursalAction } from "@/app/admin/sucursales/actions";

export function EliminarSucursalButton({
  sucursalId,
  nombre,
}: {
  sucursalId: number;
  nombre: string;
}) {
  return (
    <form
      action={deleteSucursalAction}
      className="inline"
      onSubmit={(e) => {
        const ok = window.confirm(
          `¿Eliminar la sucursal «${nombre}»? Esta acción no se puede deshacer.`
        );
        if (!ok) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={sucursalId} />
      <button
        type="submit"
        className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20"
      >
        Eliminar
      </button>
    </form>
  );
}
