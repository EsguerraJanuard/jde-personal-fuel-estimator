import type { Metadata } from "next";
import { PresetsView } from "@/components/PresetsView";

export const metadata: Metadata = {
  title: "Presets · Ertiga Fuel",
};

export default function PresetsPage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 pt-5 pb-[calc(9.5rem+env(safe-area-inset-bottom))]">
      <header className="mb-5 space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
          2014&ndash;2018 Suzuki Ertiga 1.4L AT
        </p>
        <h1 className="text-xl font-bold tracking-tight text-fg">
          Route Presets
        </h1>
        <p className="text-sm text-muted">
          Save the routes you drive often
        </p>
      </header>

      <PresetsView />
    </main>
  );
}
