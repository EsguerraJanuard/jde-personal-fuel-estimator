import type { ReactNode } from "react";
import type { CompareResult } from "@/engine/types";
import { formatKm, formatLiters, formatPesos } from "@/lib/format";

interface CompareSummaryProps {
  result: CompareResult;
  labelA: string;
  labelB: string;
}

function Row({ label, a, b }: { label: string; a: ReactNode; b: ReactNode }) {
  return (
    <tr className="border-t border-line">
      <th
        scope="row"
        className="py-2 pr-2 text-left align-top text-xs font-medium text-muted"
      >
        {label}
      </th>
      <td className="py-2 pl-2 text-right align-top font-mono text-sm text-fg break-words">
        {a}
      </td>
      <td className="py-2 pl-2 text-right align-top font-mono text-sm text-fg break-words">
        {b}
      </td>
    </tr>
  );
}

function CostCell({
  value,
  isCheaper,
}: {
  value: number;
  isCheaper: boolean;
}) {
  return (
    <span className={isCheaper ? "font-semibold text-go" : undefined}>
      {formatPesos(value)}
      {isCheaper ? (
        <span className="block font-sans text-xs">Cheaper</span>
      ) : null}
    </span>
  );
}

function CapCell({ blocked }: { blocked: boolean }) {
  return (
    <span
      className={blocked ? "font-semibold text-danger" : "font-semibold text-go"}
    >
      {blocked ? "No (over)" : "Yes"}
    </span>
  );
}

/**
 * Compact two-column comparison of the two routes. Uses engine values only (format, never re-round).
 */
export function CompareSummary({ result, labelA, labelB }: CompareSummaryProps) {
  const a = result.routeA;
  const b = result.routeB;
  const hasCap = a.exactCapChecks.length > 0 || b.exactCapChecks.length > 0;
  const cheaper: "A" | "B" | null =
    a.exactEffectiveCost === b.exactEffectiveCost
      ? null
      : a.exactEffectiveCost < b.exactEffectiveCost
        ? "A"
        : "B";

  return (
    <div className="min-w-0 rounded-2xl border border-line bg-surface p-4">
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">Route comparison</caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="w-[30%] pb-2 text-left text-xs font-medium text-muted"
            >
              Metric
            </th>
            <th
              scope="col"
              className="pb-2 pl-2 text-right text-sm font-semibold text-fg break-words"
            >
              {labelA}
            </th>
            <th
              scope="col"
              className="pb-2 pl-2 text-right text-sm font-semibold text-fg break-words"
            >
              {labelB}
            </th>
          </tr>
        </thead>
        <tbody>
          <Row
            label="Distance"
            a={formatKm(a.totalDistanceKm)}
            b={formatKm(b.totalDistanceKm)}
          />
          <Row
            label="Exact fuel"
            a={formatLiters(a.exactLiters)}
            b={formatLiters(b.exactLiters)}
          />
          <Row
            label="Exact cost"
            a={
              <CostCell
                value={a.exactEffectiveCost}
                isCheaper={cheaper === "A"}
              />
            }
            b={
              <CostCell
                value={b.exactEffectiveCost}
                isCheaper={cheaper === "B"}
              />
            }
          />
          <Row
            label="Safe fuel"
            a={formatLiters(a.safeLiters)}
            b={formatLiters(b.safeLiters)}
          />
          <Row
            label="Safe cost"
            a={formatPesos(a.safeEffectiveCost)}
            b={formatPesos(b.safeEffectiveCost)}
          />
          <Row
            label="ETA"
            a={`${result.routeAEtaMinutes} min`}
            b={`${result.routeBEtaMinutes} min`}
          />
          {hasCap ? (
            <Row
              label="Within cap?"
              a={<CapCell blocked={a.isHardBlocked} />}
              b={<CapCell blocked={b.isHardBlocked} />}
            />
          ) : null}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-muted">
        Costs are after rebate. &ldquo;Safe&rdquo; includes the reserve
        allowance.
      </p>
    </div>
  );
}
