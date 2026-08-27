"use client";

import { PanelNavTabs, type PanelNavTab } from "@/app/_components/panel-nav-tabs";

const tabs: readonly PanelNavTab[] = [
  { href: "/admin/reportes", label: "Ventas y compras", match: (p) => p === "/admin/reportes" },
  {
    href: "/admin/reportes/ingresos-egresos",
    label: "Ingresos / egresos",
    match: (p) => p.startsWith("/admin/reportes/ingresos-egresos"),
  },
];

export function ReportesNavTabs() {
  return <PanelNavTabs tabs={tabs} ariaLabel="Reportes admin" accent="sky" />;
}
