import { EFFICIENCY_CONFIG } from "@/config/efficiency";
import { calculateTrip, round2 } from "@/engine/calculator";
import type {
  CompareInput,
  CompareResult,
  Result,
  Verdict,
} from "@/engine/types";
import { validateCompareInput } from "@/engine/validators";

function formatEtaComparison(etaPenalty: number, otherLabel: string): string {
  if (etaPenalty < 0) {
    return `${Math.abs(etaPenalty)} min faster than ${otherLabel}`;
  }
  if (etaPenalty === 0) {
    return `0 min ETA difference vs ${otherLabel}`;
  }
  return `${etaPenalty} min slower than ${otherLabel}`;
}

/**
 * Validates and compares two alternative routes under shared climate, passenger, and fuel economics.
 * Uses each route's rounded exactEffectiveCost so verdicts match displayed currency amounts.
 * Never throws on invalid input.
 */
export function compareRoutes(input: CompareInput): Result<CompareResult> {
  const validated = validateCompareInput(input);
  if (!validated.ok) {
    return validated;
  }

  const { routeA, routeB, climate, passengerTier, economics, baselineKmPerL } =
    validated.data;

  const tripA = calculateTrip({
    legs: routeA.legs,
    climate,
    passengerTier,
    economics,
    baselineKmPerL,
  });
  if (!tripA.ok) {
    return tripA;
  }

  const tripB = calculateTrip({
    legs: routeB.legs,
    climate,
    passengerTier,
    economics,
    baselineKmPerL,
  });
  if (!tripB.ok) {
    return tripB;
  }

  const costA = tripA.data.exactEffectiveCost;
  const costB = tripB.data.exactEffectiveCost;
  const etaA = round2(routeA.etaMinutes);
  const etaB = round2(routeB.etaMinutes);
  const etaDifferenceMinutes = round2(etaB - etaA);

  const labelA = routeA.label?.trim() || "Route A";
  const labelB = routeB.label?.trim() || "Route B";

  if (costA === costB) {
    const etaNote =
      etaDifferenceMinutes === 0
        ? "with a 0 min ETA difference"
        : `with a ${Math.abs(etaDifferenceMinutes)} min ETA difference`;
    return {
      ok: true,
      data: {
        verdict: "TOSS_UP",
        recommendedRoute: null,
        reason: `Both routes cost the same (₱0.00 savings) ${etaNote}, so either route is a toss-up.`,
        routeA: tripA.data,
        routeB: tripB.data,
        routeAEtaMinutes: etaA,
        routeBEtaMinutes: etaB,
        pesoSavings: 0,
        etaDifferenceMinutes,
      },
    };
  }

  const cheaperRoute: "A" | "B" = costA < costB ? "A" : "B";
  const cheaperLabel = cheaperRoute === "A" ? labelA : labelB;
  const otherLabel = cheaperRoute === "A" ? labelB : labelA;

  const lowerCost = cheaperRoute === "A" ? costA : costB;
  const higherCost = cheaperRoute === "A" ? costB : costA;
  const pesoSavings = round2(higherCost - lowerCost);

  const cheaperEta = cheaperRoute === "A" ? etaA : etaB;
  const otherEta = cheaperRoute === "A" ? etaB : etaA;
  const etaPenalty = round2(cheaperEta - otherEta);

  const { minPesoSavings, maxEtaPenaltyMinutes } =
    EFFICIENCY_CONFIG.comparatorThresholds;
  const qualifiesForGo =
    pesoSavings >= minPesoSavings && etaPenalty <= maxEtaPenaltyMinutes;

  const verdict: Verdict = qualifiesForGo ? "GO" : "TOSS_UP";
  const recommendedRoute: "A" | "B" | null = qualifiesForGo
    ? cheaperRoute
    : null;

  let reason: string;
  if (qualifiesForGo) {
    reason = `Go with ${cheaperLabel} to save ₱${pesoSavings.toFixed(2)} (${formatEtaComparison(etaPenalty, otherLabel)}).`;
  } else if (pesoSavings < minPesoSavings) {
    reason = `Toss-up because ${cheaperLabel} saves only ₱${pesoSavings.toFixed(2)} (${formatEtaComparison(etaPenalty, otherLabel)}), below the ₱${minPesoSavings.toFixed(2)} threshold.`;
  } else {
    reason = `Toss-up because ${cheaperLabel} saves ₱${pesoSavings.toFixed(2)} but is ${etaPenalty} min slower than ${otherLabel}, exceeding the ${maxEtaPenaltyMinutes} min limit.`;
  }

  return {
    ok: true,
    data: {
      verdict,
      recommendedRoute,
      reason,
      routeA: tripA.data,
      routeB: tripB.data,
      routeAEtaMinutes: etaA,
      routeBEtaMinutes: etaB,
      pesoSavings,
      etaDifferenceMinutes,
    },
  };
}
