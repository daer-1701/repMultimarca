"use client";

import { PanelNavTabs, type PanelNavTab } from "@/app/_components/panel-nav-tabs";

const tabs: readonly PanelNavTab[] = [
  { href: "/admin/caja-solicitudes", label: "Pendientes", match: (p) => p === "/admin/caja-solicitudes" },
  {
    href: "/admin/caja-solicitudes/historial",
    label: "Historial",
    match: (p) => p === "/admin/caja-solicitudes/historial",
  },
];

export function CajaSolicitudesNavTabs() {
  return <PanelNavTabs tabs={tabs} ariaLabel="Solicitudes de caja" accent="rose" />;
}
