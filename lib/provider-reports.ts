import { db } from "@/lib/db";
import { getProviderAssetScopeWhere } from "@/lib/scoping";
import type { AppSession } from "@/lib/session";
import { isOperatorRole, isSuperAdminRole } from "@/lib/roles";
import { PERMISSION_KEYS } from "@/constants";
import { hasPermission } from "@/lib/permissions";
import { Prisma } from "@/lib/generated/prisma/client";

export type ProviderReportRow = {
  id: string;
  organizationName: string;
  ain: string;
  name: string;
  status: string;
  condition: string;
  branch: string;
};

export async function loadProviderAssetReport(
  session: AppSession,
  providerId?: string | null,
  options?: { skip?: number; take?: number; q?: string },
) {
  if (!isOperatorRole(session.role) || !hasPermission(session.role, PERMISSION_KEYS.PROVIDER_REPORTS)) {
    throw new Error("FORBIDDEN");
  }

  const selectedProviderId = isSuperAdminRole(session.role) ? providerId || null : session.serviceProviderId;
  const assetWhere = getProviderAssetScopeWhere(session, selectedProviderId);
  const registerWhere: Prisma.AssetWhereInput = options?.q
    ? {
        AND: [
          assetWhere,
          {
            OR: [
              { ain: { contains: options.q, mode: "insensitive" } },
              { name: { contains: options.q, mode: "insensitive" } },
              { organization: { name: { contains: options.q, mode: "insensitive" } } },
              { branch: { name: { contains: options.q, mode: "insensitive" } } },
            ],
          },
        ],
      }
    : assetWhere;

  const [assets, registerTotal, statusTotals, conditionTotals, orgTotals] = await Promise.all([
    db.asset.findMany({
      where: registerWhere,
      orderBy: [{ organization: { name: "asc" } }, { ain: "asc" }],
      ...(options?.take != null ? { skip: options.skip ?? 0, take: options.take } : {}),
      select: {
        id: true,
        ain: true,
        name: true,
        status: true,
        condition: true,
        branch: { select: { name: true } },
        organization: { select: { name: true } },
      },
    }),
    db.asset.count({ where: registerWhere }),
    db.asset.groupBy({
      by: ["status"],
      where: assetWhere,
      _count: { _all: true },
    }),
    db.asset.groupBy({
      by: ["condition"],
      where: assetWhere,
      _count: { _all: true },
    }),
    db.asset.groupBy({
      by: ["organizationId"],
      where: assetWhere,
      _count: { _all: true },
    }),
  ]);

  const organizationIds = orgTotals.map((row) => row.organizationId);
  const organizations = organizationIds.length
    ? await db.organization.findMany({
        where: { id: { in: organizationIds } },
        select: { id: true, name: true, serviceProviderId: true },
      })
    : [];
  const orgName = new Map(organizations.map((org) => [org.id, org.name]));

  return {
    selectedProviderId,
    rows: assets.map((asset) => ({
      id: asset.id,
      organizationName: asset.organization.name,
      ain: asset.ain,
      name: asset.name,
      status: asset.status,
      condition: asset.condition,
      branch: asset.branch.name,
    })) satisfies ProviderReportRow[],
    registerTotal,
    statusTotals: statusTotals.map((row) => ({ key: row.status, count: row._count._all })),
    conditionTotals: conditionTotals.map((row) => ({ key: row.condition, count: row._count._all })),
    organizationTotals: orgTotals.map((row) => ({
      organizationId: row.organizationId,
      name: orgName.get(row.organizationId) ?? row.organizationId,
      count: row._count._all,
    })),
    total: statusTotals.reduce((sum, row) => sum + row._count._all, 0),
  };
}

function csvEscape(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function providerReportCsv(rows: ProviderReportRow[]) {
  const header = ["Organization", "AIN", "Name", "Status", "Condition", "Branch"];
  const lines = [
    header.join(","),
    ...rows.map((row) =>
      [row.organizationName, row.ain, row.name, row.status, row.condition, row.branch].map(csvEscape).join(","),
    ),
  ];
  return `${lines.join("\n")}\n`;
}
