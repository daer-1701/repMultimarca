"use client";

import { PanelNavTabs, type PanelNavTab } from "@/app/_components/panel-nav-tabs";

const tabs: readonly PanelNavTab[] = [
  { href: "/admin/traspasos", label: "Nuevo traspaso", match: (p) => p === "/admin/traspasos" },
  {
    href: "/admin/traspasos/historial",
    label: "Historial",
    match: (p) => p === "/admin/traspasos/historial" || /^\/admin\/traspasos\/\d+$/.test(p),
  },
];

export function TraspasosNavTabs() {
  return <PanelNavTabs tabs={tabs} ariaLabel="Traspasos" accent="sky" />;
}
