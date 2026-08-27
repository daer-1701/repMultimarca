"use client";

import { deleteUsuarioAction } from "@/app/admin/usuarios/actions";

export function EliminarUsuarioButton({
  usuarioId,
  username,
  disabled,
  disabledTitle,
}: {
  usuarioId: number;
  username: string;
  disabled?: boolean;
  disabledTitle?: string;
}) {
  return (
    <form
      action={deleteUsuarioAction}
      className="inline"
      onSubmit={(e) => {
        if (disabled) {
          e.preventDefault();
          return;
        }
        const ok = window.confirm(
          `¿Eliminar el usuario «${username}»? Esta acción no se puede deshacer.`
        );
        if (!ok) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={usuarioId} />
      <button
        type="submit"
        disabled={disabled}
        title={disabled ? disabledTitle : "Eliminar usuario"}
        className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Eliminar
      </button>
    </form>
  );
}
