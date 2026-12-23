import { db } from "@/lib/db";
import { RECOMMENDATION_STATE } from "@/constants";

function currentQuarterBounds(now = new Date()) {
  const quarter = Math.floor(now.getMonth() / 3);
  return {
    periodStart: new Date(now.getFullYear(), quarter * 3, 1),
    periodEnd: new Date(now.getFullYear(), quarter * 3 + 3, 0),
  };
}

export async function computeBudgetForPeriod(
  organizationId: string,
  branchId: string | null,
  periodStart: Date,
  periodEnd: Date,
) {
  const totals = await db.replacementEvaluation.aggregate({
    _count: { _all: true },
    _sum: { estimatedReplacementCost: true },
    where: {
      state: { in: [RECOMMENDATION_STATE.APPROACHING, RECOMMENDATION_STATE.OVERDUE] },
      recommendedReplaceDate: { gte: periodStart, lte: periodEnd },
      asset: {
        organizationId,
        ...(branchId ? { branchId } : {}),
      },
    },
  });

  return {
    totalAssetsDue: totals._count._all,
    estimatedTotalCost: totals._sum.estimatedReplacementCost ?? 0,
  };
}

export async function snapshotBudgetForPeriod(
  organizationId: string,
  branchId: string | null,
  periodStart: Date,
  periodEnd: Date,
) {
  const computed = await computeBudgetForPeriod(organizationId, branchId, periodStart, periodEnd);

  await db.budgetForecastSnapshot.create({
    data: {
      organizationId,
      branchId,
      periodStart,
      periodEnd,
      totalAssetsDue: computed.totalAssetsDue,
      estimatedTotalCost: computed.estimatedTotalCost,
    },
  });

  return computed;
}

export async function currentQuarterBudget(organizationId: string, branchId: string | null) {
  const { periodStart, periodEnd } = currentQuarterBounds();
  return computeBudgetForPeriod(organizationId, branchId, periodStart, periodEnd);
}

export async function snapshotCurrentQuarter(organizationId: string, branchId: string | null) {
  const { periodStart, periodEnd } = currentQuarterBounds();
  return snapshotBudgetForPeriod(organizationId, branchId, periodStart, periodEnd);
}
