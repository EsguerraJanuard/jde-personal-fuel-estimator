import type { CompareResult } from "@/engine/types";

interface GoBadgeProps {
  result: CompareResult;
  labelA: string;
  labelB: string;
}

/**
 * Large GO / TOSS-UP verdict pill with the engine's one-sentence reason.
 * GO is a solid white pill; TOSS-UP is an outlined one.
 */
export function GoBadge({ result, labelA, labelB }: GoBadgeProps) {
  const isGo = result.verdict === "GO";
  const recommendedLabel =
    result.recommendedRoute === "A"
      ? labelA
      : result.recommendedRoute === "B"
        ? labelB
        : null;

  return (
    <div
      role="status"
      className="min-w-0 space-y-3 rounded-2xl border border-line bg-surface p-4"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <span
          className={`inline-flex min-h-12 items-center rounded-full px-6 text-2xl font-extrabold tracking-wide ${
            isGo ? "bg-fg text-bg" : "border-2 border-fg text-fg"
          }`}
        >
          {isGo ? "GO" : "TOSS-UP"}
        </span>
        <span className="min-w-0 text-base font-semibold text-fg break-words">
          {isGo && recommendedLabel ? recommendedLabel : "Either route"}
        </span>
      </div>

      <p className="text-sm text-fg break-words">{result.reason}</p>
    </div>
  );
}
