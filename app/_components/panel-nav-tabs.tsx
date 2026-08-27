"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type PanelNavTab = {
  href: string;
  label: string;
  match: (pathname: string) => boolean;
};

export type PanelNavTabAccent = "rose" | "sky" | "amber";

const ACCENT_ACTIVE: Record<PanelNavTabAccent, string> = {
  rose: "bg-rose-500/20 text-rose-100 ring-1 ring-rose-500/35",
  sky: "bg-sky-500/20 text-sky-100 ring-1 ring-sky-500/35",
  amber: "bg-amber-500/20 text-amber-100 ring-1 ring-amber-500/35",
};

const ACCENT_IDLE =
  "border border-white/10 text-slate-400 hover:bg-white/5 hover:text-slate-100";

export function PanelNavTabs({
  tabs,
  ariaLabel,
  accent = "sky",
}: {
  tabs: readonly PanelNavTab[];
  ariaLabel: string;
  accent?: PanelNavTabAccent;
}) {
  const pathname = usePathname();
  const activeClass = ACCENT_ACTIVE[accent];

  return (
    <nav className="mb-6 flex flex-wrap gap-2 border-b border-white/10 pb-4" aria-label={ariaLabel}>
      {tabs.map((tab) => {
        const active = tab.match(pathname);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              active ? activeClass : ACCENT_IDLE
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
