import { NON_BILLABLE_ASSET_STATUSES } from "@/constants";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";

type CatalogClient = Prisma.TransactionClient | typeof db;

export async function countActiveProviderOrganizations(
  serviceProviderId: string,
  client: CatalogClient = db,
): Promise<number> {
  return client.organization.count({
    where: { serviceProviderId, isActive: true },
  });
}

export async function countBillableAssets(organizationId: string, client: CatalogClient = db): Promise<number> {
  return client.asset.count({
    where: {
      organizationId,
      status: { notIn: [...NON_BILLABLE_ASSET_STATUSES] },
    },
  });
}

export async function countActiveProviderOrganizationsByIds(serviceProviderIds: string[]) {
  if (serviceProviderIds.length === 0) return new Map<string, number>();
  const rows = await db.organization.groupBy({
    by: ["serviceProviderId"],
    where: { serviceProviderId: { in: serviceProviderIds }, isActive: true },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.serviceProviderId, row._count._all]));
}

export async function countBillableAssetsByOrgIds(organizationIds: string[]) {
  if (organizationIds.length === 0) return new Map<string, number>();
  const rows = await db.asset.groupBy({
    by: ["organizationId"],
    where: {
      organizationId: { in: organizationIds },
      status: { notIn: [...NON_BILLABLE_ASSET_STATUSES] },
    },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.organizationId, row._count._all]));
}
