import { db } from "@/lib/db";
import { ASSET_STATUS, RECOMMENDATION_STATE } from "@/constants";
import { evaluateReplacement } from "@/lib/replacement";

const TERMINAL_STATUSES = [ASSET_STATUS.DISPOSED, ASSET_STATUS.DONATED, ASSET_STATUS.SOLD] as const;

export async function syncReplacementForAsset(assetId: string) {
  const asset = await db.asset.findUnique({
    where: { id: assetId },
    select: {
      id: true,
      isActive: true,
      status: true,
      organizationId: true,
      categoryId: true,
      purchaseDate: true,
      purchaseCost: true,
      category: { select: { replacementYears: true, disposalGraceMonths: true } },
    },
  });
  if (!asset) return;

  if (!asset.isActive || TERMINAL_STATUSES.includes(asset.status as (typeof TERMINAL_STATUSES)[number])) {
    await db.replacementEvaluation.deleteMany({ where: { assetId: asset.id } });
    return;
  }

  const policy =
    (await db.replacementPolicy.findFirst({
      where: {
        organizationId: asset.organizationId,
        categoryId: asset.categoryId,
      },
    })) ??
    (await db.replacementPolicy.findFirst({
      where: { organizationId: asset.organizationId, isDefault: true },
    }));

  const replacementYears = policy?.replacementYears ?? asset.category.replacementYears;
  const disposalGraceMonths = policy?.disposalGraceMonths ?? asset.category.disposalGraceMonths;

  const result = evaluateReplacement({
    purchaseDate: asset.purchaseDate,
    replacementYears,
    disposalGraceMonths,
    estimatedReplacementCost: Number(asset.purchaseCost),
  });

  await db.replacementEvaluation.deleteMany({ where: { assetId: asset.id } });
  await db.replacementEvaluation.create({
    data: {
      assetId: asset.id,
      expectedEndOfLifeDate: result.expectedEndOfLifeDate,
      recommendedReplaceDate: result.recommendedReplaceDate,
      disposalEligibleDate: result.disposalEligibleDate,
      state: result.state,
      estimatedReplacementCost: result.estimatedReplacementCost,
    },
  });

  if (result.state === RECOMMENDATION_STATE.OVERDUE && new Date() >= result.disposalEligibleDate) {
    const existing = await db.disposalRecommendation.findFirst({
      where: { assetId: asset.id },
      orderBy: { recommendedAt: "desc" },
    });
    if (!existing) {
      await db.disposalRecommendation.create({
        data: {
          assetId: asset.id,
          state: result.state,
          recommendedAt: new Date(),
          reason: "Asset exceeded end-of-life and disposal grace period.",
        },
      });
    }
  }
}

export async function recomputeReplacementForOrg(organizationId: string, branchId?: string | null) {
  const [assets, policies] = await Promise.all([
    db.asset.findMany({
      where: {
        organizationId,
        isActive: true,
        status: { notIn: [...TERMINAL_STATUSES] },
        ...(branchId ? { branchId } : {}),
      },
      select: {
        id: true,
        categoryId: true,
        purchaseDate: true,
        purchaseCost: true,
        category: { select: { replacementYears: true, disposalGraceMonths: true } },
      },
      take: 500,
    }),
    db.replacementPolicy.findMany({
      where: { organizationId },
      select: {
        categoryId: true,
        isDefault: true,
        replacementYears: true,
        disposalGraceMonths: true,
      },
    }),
  ]);

  if (!assets.length) return;

  const policyByCategory = new Map(policies.map((policy) => [policy.categoryId, policy]));
  const defaultPolicy = policies.find((policy) => policy.isDefault) ?? null;
  const now = new Date();
  const assetIds = assets.map((asset) => asset.id);

  const evaluations = assets.map((asset) => {
    const policy = policyByCategory.get(asset.categoryId) ?? defaultPolicy;
    const result = evaluateReplacement({
      purchaseDate: asset.purchaseDate,
      replacementYears: policy?.replacementYears ?? asset.category.replacementYears,
      disposalGraceMonths: policy?.disposalGraceMonths ?? asset.category.disposalGraceMonths,
      estimatedReplacementCost: Number(asset.purchaseCost),
    });
    return { assetId: asset.id, result };
  });

  const overdueIds = evaluations
    .filter((row) => row.result.state === RECOMMENDATION_STATE.OVERDUE && now >= row.result.disposalEligibleDate)
    .map((row) => row.assetId);

  const existingDisposals = overdueIds.length
    ? await db.disposalRecommendation.findMany({
        where: { assetId: { in: overdueIds } },
        select: { assetId: true },
        distinct: ["assetId"],
      })
    : [];
  const assetsWithDisposal = new Set(existingDisposals.map((row) => row.assetId));

  await db.$transaction([
    db.replacementEvaluation.deleteMany({ where: { assetId: { in: assetIds } } }),
    db.replacementEvaluation.createMany({
      data: evaluations.map(({ assetId, result }) => ({
        assetId,
        expectedEndOfLifeDate: result.expectedEndOfLifeDate,
        recommendedReplaceDate: result.recommendedReplaceDate,
        disposalEligibleDate: result.disposalEligibleDate,
        state: result.state,
        estimatedReplacementCost: result.estimatedReplacementCost,
      })),
    }),
    ...(overdueIds
      .filter((assetId) => !assetsWithDisposal.has(assetId))
      .map((assetId) =>
        db.disposalRecommendation.create({
          data: {
            assetId,
            state: RECOMMENDATION_STATE.OVERDUE,
            recommendedAt: now,
            reason: "Asset exceeded end-of-life and disposal grace period.",
          },
        }),
      )),
  ]);
}
