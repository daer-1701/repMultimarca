"use client";

import { PanelNavTabs, type PanelNavTab } from "@/app/_components/panel-nav-tabs";

const tabs: readonly PanelNavTab[] = [
  { href: "/admin/importacion", label: "Realizar compra", match: (p) => p === "/admin/importacion" },
  {
    href: "/admin/compras",
    label: "Listado compras",
    match: (p) => p === "/admin/compras" || p.startsWith("/admin/compras/"),
  },
];

export function ComprasNavTabs() {
  return <PanelNavTabs tabs={tabs} ariaLabel="Compras" accent="rose" />;
}
