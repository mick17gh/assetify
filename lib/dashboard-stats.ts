import { ASSET_STATUS } from "@/constants";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";

export async function dashboardAssetKpis(assetScope: Prisma.AssetWhereInput, now: Date, soon: Date) {
  const [totalAssets, warrantyExpiringSoon, pendingOnboarding] = await Promise.all([
    db.asset.count({ where: assetScope }),
    db.asset.count({
      where: { ...assetScope, isActive: true, warrantyExpiryDate: { gte: now, lte: soon } },
    }),
    db.asset.count({ where: { ...assetScope, status: ASSET_STATUS.PENDING_ONBOARDING } }),
  ]);

  return { totalAssets, warrantyExpiringSoon, pendingOnboarding };
}

export async function dashboardPurchaseYears(assetScope: Prisma.AssetWhereInput) {
  const rows = await db.asset.findMany({
    where: assetScope,
    select: { purchaseDate: true },
    distinct: ["purchaseDate"],
  });
  return [...new Set(rows.map((row) => String(row.purchaseDate.getUTCFullYear())))].sort();
}
