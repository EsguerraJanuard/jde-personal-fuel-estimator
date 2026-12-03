"use client";

import type { RefObject } from "react";
import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import type {
  CapCheck,
  LegResult,
  RoadType,
  TripResult,
} from "@/engine/types";
import {
  formatKm,
  formatKmPerL,
  formatLiters,
  formatPenaltyPercent,
  formatPesos,
  formatSignedLiters,
  formatSignedPesos,
} from "@/lib/format";

interface ResultCardProps {
  result: TripResult;
  isStale?: boolean;
  resultRef?: RefObject<HTMLElement | null>;
  /** Heading text. Default "Trip Estimate". */
  title?: string;
  /** Prefix for DOM ids so two cards can coexist on one page. Default "trip". */
  idPrefix?: string;
}

const ROAD_LABELS: Record<RoadType, string> = {
  local: "Local",
  national: "National",
  bypass: "Bypass",
  expressway: "Expressway",
};

function legRoadLabel(leg: LegResult): string {
  if (leg.roadMix && leg.roadMix.length > 0) {
    const parts = leg.roadMix.map(
      (share) => `${share.sharePercent}% ${ROAD_LABELS[share.roadType]}`,
    );
    return `Mixed: ${parts.join(", ")}`;
  }
  return ROAD_LABELS[leg.roadType];
}

/**
 * Describes how a leg's fuel economy differs from the dashboard figure (the usual conditions).
 */
function legAdjustmentLabel(penaltyFraction: number): string {
  if (penaltyFraction === 0) {
    return "your usual conditions";
  }
  const percent = formatPenaltyPercent(Math.abs(penaltyFraction));
  return penaltyFraction > 0
    ? `-${percent} km/L vs your usual`
    : `+${percent} km/L vs your usual`;
}

function formatCapDelta(check: CapCheck): string {
  const formatted =
    check.capType === "liter"
      ? formatSignedLiters(check.difference)
      : formatSignedPesos(check.difference);

  if (check.isOver) {
    return `${formatted} (over)`;
  }
  if (check.difference === 0) {
    return `${formatted} (at limit)`;
  }
  return `${formatted} left`;
}

function formatCapTitle(check: CapCheck): string {
  return check.capType === "liter"
    ? `Liter cap (${formatLiters(check.capValue)})`
    : `Peso cap (${formatPesos(check.capValue)})`;
}

/**
 * Glanceable trip estimate: exact and safe amounts, then every leg listed underneath (always visible).
 */
export function ResultCard({
  result,
  isStale = false,
  resultRef,
  title = "Trip Estimate",
  idPrefix = "trip",
}: ResultCardProps) {
  const headingId = `${idPrefix}-result-heading`;
  const hardBlockWarnings = result.warnings.filter((warning) =>
    warning.startsWith("Hard block"),
  );
  const advisoryWarnings = result.warnings.filter(
    (warning) => !warning.startsWith("Hard block"),
  );

  const { contingencyMultiplier, reserveFloorLiters } =
    EFFICIENCY_CONFIG.safeAllowance;

  return (
    <section
      ref={resultRef}
      aria-live="polite"
      aria-labelledby={headingId}
      className="min-w-0 scroll-mt-4 space-y-4 rounded-2xl border border-line bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base font-semibold text-fg">
            {title}
          </h2>
          <p className="text-xs text-muted">
            {formatKm(result.totalDistanceKm)} total &middot;{" "}
            {formatKmPerL(result.weightedAverageKmPerL)} avg
          </p>
        </div>
        {isStale ? (
          <span className="rounded-full border border-fg/50 px-2.5 py-1 text-xs font-medium text-fg">
            Inputs changed
          </span>
        ) : null}
      </div>

      {result.isHardBlocked ? (
        <div
          role="alert"
          className="min-w-0 space-y-1.5 rounded-xl border-2 border-fg bg-bg p-3.5"
        >
          <p className="text-sm font-bold text-danger">
            Hard Block &mdash; Cap Exceeded
          </p>
          {hardBlockWarnings.map((warning) => (
            <p key={warning} className="text-sm text-fg break-words">
              {warning}
            </p>
          ))}
        </div>
      ) : null}

      {advisoryWarnings.length > 0 ? (
        <div className="min-w-0 space-y-1.5 rounded-xl border border-fg/50 bg-bg p-3.5">
          <p className="text-sm font-semibold text-warn">Advisory</p>
          {advisoryWarnings.map((warning) => (
            <p key={warning} className="text-sm text-fg break-words">
              {warning}
            </p>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-line bg-raised p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Exact
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-fg break-words">
            {formatLiters(result.exactLiters)}
          </p>
          <p className="mt-1 font-mono text-xl font-semibold text-fg break-words">
            {formatPesos(result.exactEffectiveCost)}
          </p>
          <p className="mt-1 text-xs text-muted">
            Raw: {formatPesos(result.exactRawCost)}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-fg/50 bg-raised p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-fg">
            Safe allowance / fill at least
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-fg break-words">
            {formatLiters(result.safeLiters)}
          </p>
          <p className="mt-1 font-mono text-xl font-semibold text-fg break-words">
            {formatPesos(result.safeEffectiveCost)}
          </p>
          <p className="mt-1 text-xs text-muted">
            Raw: {formatPesos(result.safeRawCost)} &middot; +
            {formatPenaltyPercent(contingencyMultiplier - 1)} &amp;{" "}
            {formatLiters(reserveFloorLiters)}
          </p>
        </div>
      </div>

      {result.exactCapChecks.length > 0 ? (
        <div className="min-w-0 space-y-2.5 rounded-xl border border-line bg-bg/60 p-3.5">
          <h3 className="text-sm font-semibold text-fg">
            Budget &amp; Cap Status
          </h3>
          <div className="space-y-3">
            {result.exactCapChecks.map((exactCheck, idx) => {
              const safeCheck = result.safeCapChecks[idx];
              return (
                <div
                  key={exactCheck.capType}
                  className="min-w-0 space-y-1.5 border-t border-line pt-2.5 first:border-t-0 first:pt-0"
                >
                  <p className="text-xs font-medium text-muted">
                    {formatCapTitle(exactCheck)}
                  </p>
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-fg">Exact</span>
                    <span
                      className={`font-mono font-semibold ${
                        exactCheck.isOver ? "text-danger" : "text-go"
                      }`}
                    >
                      {formatCapDelta(exactCheck)}
                    </span>
                  </div>
                  {safeCheck ? (
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="text-muted">Safe (advisory)</span>
                      <span
                        className={`font-mono font-semibold ${
                          safeCheck.isOver ? "text-warn" : "text-go"
                        }`}
                      >
                        {formatCapDelta(safeCheck)}
                      </span>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {result.maxReachableKm !== null && result.maxSafeReachableKm !== null ? (
        <div className="min-w-0 space-y-2 rounded-xl border border-line bg-bg/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-fg">
              Reachable Range Under Cap
            </h3>
            {result.governingCapType ? (
              <span className="text-xs text-muted">
                {result.governingCapType === "liter"
                  ? "Liter cap governs"
                  : "Peso cap governs"}
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted">Max reachable</p>
              <p className="font-mono text-base font-semibold text-fg">
                {formatKm(result.maxReachableKm)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted">Max safe reachable</p>
              <p className="font-mono text-base font-semibold text-fg">
                {formatKm(result.maxSafeReachableKm)}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="min-w-0 space-y-1">
        <h3 className="text-sm font-semibold text-fg">
          Per-leg breakdown ({result.legs.length})
        </h3>
        <div className="divide-y divide-line border-t border-line">
          {result.legs.map((leg) => (
            <div key={leg.legIndex} className="min-w-0 space-y-1 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-fg">
                  Leg {leg.legIndex + 1} &middot; {legRoadLabel(leg)} (
                  {formatKm(leg.distanceKm)})
                </span>
                <span className="font-mono font-semibold text-fg">
                  {formatLiters(leg.liters)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>
                  {formatKmPerL(leg.effectiveKmPerL)} &middot;{" "}
                  {legAdjustmentLabel(leg.totalPenaltyFraction)}
                </span>
                <span className="font-mono text-fg">
                  {formatPesos(leg.effectiveCost)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
