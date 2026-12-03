"use client";

import Link from "next/link";

interface BottomBarProps {
  activeTab: "estimate" | "compare";
  onOpenPresets: () => void;
  presetsOpen: boolean;
}

/**
 * Fixed thumb-zone navigation bar with safe-area bottom inset padding.
 */
export function BottomBar({
  activeTab,
  onOpenPresets,
  presetsOpen,
}: BottomBarProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid max-w-md grid-cols-3 gap-1.5 px-3 py-1.5">
        <Link
          href="/"
          aria-current={activeTab === "estimate" ? "page" : undefined}
          className={`flex min-h-12 min-w-0 items-center justify-center rounded-xl px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg ${
            activeTab === "estimate"
              ? "bg-raised text-fg font-semibold"
              : "text-[#737373] hover:text-fg"
          }`}
        >
          Estimate
        </Link>

        <Link
          href="/compare"
          aria-current={activeTab === "compare" ? "page" : undefined}
          className={`flex min-h-12 min-w-0 items-center justify-center rounded-xl px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg ${
            activeTab === "compare"
              ? "bg-raised text-fg font-semibold"
              : "text-[#737373] hover:text-fg"
          }`}
        >
          Compare
        </Link>

        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={presetsOpen}
          onClick={onOpenPresets}
          className={`flex min-h-12 min-w-0 items-center justify-center rounded-xl px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg ${
            presetsOpen ? "bg-raised text-fg" : "text-[#737373] hover:text-fg"
          }`}
        >
          Presets
        </button>
      </div>
    </nav>
  );
}
