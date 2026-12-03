import { TripForm } from "@/components/TripForm";

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 pt-5 pb-[calc(9.5rem+env(safe-area-inset-bottom))]">
      <header className="mb-5 space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
          2014&ndash;2018 Suzuki Ertiga 1.4L AT
        </p>
        <h1 className="text-xl font-bold tracking-tight text-fg">
          Trip Fuel &amp; Cost Estimator
        </h1>
        <p className="text-sm text-muted">
          91-octane &middot; Central Luzon road multipliers
        </p>
      </header>

      <TripForm />
    </main>
  );
}
