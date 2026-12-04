"use client";

import Link from "next/link";

type Tab = "estimate" | "compare" | "presets";

interface BottomBarProps {
  activeTab: Tab;
}

const TABS: readonly { id: Tab; href: string; label: string }[] = [
  { id: "estimate", href: "/", label: "Estimate" },
  { id: "compare", href: "/compare", label: "Compare" },
  { id: "presets", href: "/presets", label: "Presets" },
];

/**
 * Fixed thumb-zone navigation bar with safe-area bottom inset padding.
 * Estimate, Compare and Presets are all normal pages.
 */
export function BottomBar({ activeTab }: BottomBarProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid max-w-md grid-cols-3 gap-1.5 px-3 py-1.5">
        {TABS.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-12 min-w-0 items-center justify-center rounded-xl px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg ${
                active
                  ? "font-semibold text-fg"
                  : "text-[#737373] hover:text-fg"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
