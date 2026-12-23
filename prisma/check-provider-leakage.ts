import { PrismaClient } from "../lib/generated/prisma/client";
import { USER_ROLES } from "../constants";
import { getProviderAssetScopeWhere, orgDirectoryWhere } from "../lib/scoping";
import { isUserSessionAllowed } from "../lib/session";
import type { AppSession } from "../lib/session";

const db = new PrismaClient();

function operatorSession(params: {
  role: AppSession["role"];
  serviceProviderId: string | null;
  assignedOrganizationIds?: string[];
}): AppSession {
  return {
    userId: "leak-check",
    role: params.role,
    branchId: null,
    organizationId: null,
    homeOrganizationId: null,
    serviceProviderId: params.serviceProviderId,
    assignedOrganizationIds: params.assignedOrganizationIds ?? [],
    email: "leak-check@example.com",
  };
}

async function main() {
  const [providerA, providerB, adminA, adminB, staffA, tenantA, superAdmin] = await Promise.all([
    db.serviceProvider.findUnique({ where: { name: "Asset Management Demo" } }),
    db.serviceProvider.findUnique({ where: { name: "West Africa Asset Services" } }),
    db.user.findUnique({ where: { email: "platform@assetmgmt.example" } }),
    db.user.findUnique({ where: { email: "platform-b@assetmgmt.example" } }),
    db.user.findUnique({
      where: { email: "staff-a@assetmgmt.example" },
      include: { orgAssignments: { select: { organizationId: true } } },
    }),
    db.user.findUnique({ where: { email: "admin@assetify.com" } }),
    db.user.findUnique({ where: { email: "vortextmgh@gmail.com" } }),
  ]);

  if (!providerA || !providerB || !adminA || !adminB || !staffA || !tenantA || !superAdmin) {
    throw new Error("Seeded service providers, operators, staff, or tenant admin are missing.");
  }
  if (adminA.serviceProviderId !== providerA.id || adminB.serviceProviderId !== providerB.id) {
    throw new Error("Platform Admins are not bound to the expected service providers.");
  }

  const sessionA = operatorSession({ role: USER_ROLES.PLATFORM_ADMIN, serviceProviderId: providerA.id });
  const sessionB = operatorSession({ role: USER_ROLES.PLATFORM_ADMIN, serviceProviderId: providerB.id });
  const assignedIds = staffA.orgAssignments.map((row) => row.organizationId);
  const sessionStaff = operatorSession({
    role: USER_ROLES.PLATFORM_STAFF,
    serviceProviderId: providerA.id,
    assignedOrganizationIds: assignedIds,
  });

  const [orgsA, orgsB, orgB, orgsStaff, unassignedA] = await Promise.all([
    db.organization.findMany({ where: orgDirectoryWhere(sessionA), select: { id: true, name: true, serviceProviderId: true } }),
    db.organization.findMany({ where: orgDirectoryWhere(sessionB), select: { id: true, name: true, serviceProviderId: true } }),
    db.organization.findFirst({ where: { serviceProviderId: providerB.id }, select: { id: true, name: true } }),
    db.organization.findMany({ where: orgDirectoryWhere(sessionStaff), select: { id: true, name: true } }),
    db.organization.findFirst({
      where: { serviceProviderId: providerA.id, id: { notIn: assignedIds.length ? assignedIds : ["__none__"] } },
      select: { id: true, name: true },
    }),
  ]);

  if (!orgsA.length || !orgsB.length || !orgB) {
    throw new Error("Each service provider needs at least one client organization.");
  }
  if (orgsA.some((org) => org.serviceProviderId !== providerA.id)) {
    throw new Error("Provider A directory leaked another provider's organization.");
  }
  if (orgsB.some((org) => org.serviceProviderId !== providerB.id)) {
    throw new Error("Provider B directory leaked another provider's organization.");
  }
  if (!assignedIds.length || orgsStaff.some((org) => !assignedIds.includes(org.id))) {
    throw new Error("Platform Staff directory included an unassigned organization.");
  }
  if (unassignedA) {
    const guessedStaff = await db.organization.findFirst({
      where: { AND: [{ id: unassignedA.id }, orgDirectoryWhere(sessionStaff)] },
      select: { id: true },
    });
    if (guessedStaff) {
      throw new Error("Platform Staff could open an unassigned organization by guessed ID.");
    }
  }

  const guessed = await db.organization.findFirst({
    where: { AND: [{ id: orgB.id }, orgDirectoryWhere(sessionA)] },
    select: { id: true },
  });
  if (guessed) {
    throw new Error("Provider A admin could open Provider B organization by guessed ID.");
  }

  const switchable = await db.organization.findFirst({
    where: { AND: [{ id: orgB.id }, { isActive: true }, orgDirectoryWhere(sessionA)] },
    select: { id: true },
  });
  if (switchable) {
    throw new Error("Provider A admin could switch into Provider B organization.");
  }

  const [assetsA, assetsB, assetsStaff] = await Promise.all([
    db.asset.findMany({
      where: getProviderAssetScopeWhere(sessionA),
      select: { id: true, organization: { select: { serviceProviderId: true } } },
    }),
    db.asset.findMany({
      where: getProviderAssetScopeWhere(sessionB),
      select: { id: true, organization: { select: { serviceProviderId: true } } },
    }),
    db.asset.findMany({
      where: getProviderAssetScopeWhere(sessionStaff),
      select: { id: true, organizationId: true },
    }),
  ]);
  if (assetsA.some((asset) => asset.organization.serviceProviderId !== providerA.id)) {
    throw new Error("Provider A reports leaked another provider's assets.");
  }
  if (assetsB.some((asset) => asset.organization.serviceProviderId !== providerB.id)) {
    throw new Error("Provider B reports leaked another provider's assets.");
  }
  if (assetsStaff.some((asset) => !assignedIds.includes(asset.organizationId))) {
    throw new Error("Platform Staff reports included an unassigned organization's assets.");
  }

  const originalActive = providerA.isActive;
  await db.serviceProvider.update({ where: { id: providerA.id }, data: { isActive: false } });
  try {
    const [tenantAllowed, adminAllowed, staffAllowed, superAllowed] = await Promise.all([
      isUserSessionAllowed(tenantA.id),
      isUserSessionAllowed(adminA.id),
      isUserSessionAllowed(staffA.id),
      isUserSessionAllowed(superAdmin.id),
    ]);
    if (tenantAllowed || adminAllowed || staffAllowed) {
      throw new Error("Suspended provider still allowed tenant or operator sessions.");
    }
    if (!superAllowed) {
      throw new Error("Super Admin was blocked while a provider was suspended.");
    }
  } finally {
    await db.serviceProvider.update({ where: { id: providerA.id }, data: { isActive: originalActive } });
  }

  console.log("[Leakage] Directories, staff assignments, provider reports, and freeze checks stayed isolated.");
}

main()
  .then(async () => {
    await db.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await db.$disconnect();
    process.exit(1);
  });
