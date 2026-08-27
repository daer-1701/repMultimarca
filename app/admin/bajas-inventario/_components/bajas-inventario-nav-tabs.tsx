"use client";

import { PanelNavTabs, type PanelNavTab } from "@/app/_components/panel-nav-tabs";

const tabs: readonly PanelNavTab[] = [
  { href: "/admin/bajas-inventario", label: "Nueva baja", match: (p) => p === "/admin/bajas-inventario" },
  {
    href: "/admin/bajas-inventario/historial",
    label: "Historial",
    match: (p) => p === "/admin/bajas-inventario/historial" || /^\/admin\/bajas-inventario\/\d+$/.test(p),
  },
];

export function BajasInventarioNavTabs() {
  return <PanelNavTabs tabs={tabs} ariaLabel="Bajas de inventario" accent="rose" />;
}
