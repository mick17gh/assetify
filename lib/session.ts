import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { USER_ROLES } from "@/constants";
import { db } from "@/lib/db";
import { readActiveOrgCookie } from "@/lib/active-org";
import {
  isOperatorRole,
  isPlatformStaffRole,
  isProviderBoundRole,
  isSuperAdminRole,
  isTenantRole,
} from "@/lib/roles";

export type AppSession = {
  userId: string;
  role: (typeof USER_ROLES)[keyof typeof USER_ROLES];
  branchId: string | null;
  /** Active organization used for all tenant-scoped queries. */
  organizationId: string | null;
  homeOrganizationId: string | null;
  serviceProviderId: string | null;
  assignedOrganizationIds: string[];
  email: string;
};

const getAuthSession = cache(async () => {
  return auth.api.getSession({
    headers: await headers(),
  });
});

async function resolveActiveOrganizationId(params: {
  role: AppSession["role"];
  homeOrganizationId: string | null;
  serviceProviderId: string | null;
  assignedOrganizationIds: string[];
}): Promise<string | null> {
  if (isTenantRole(params.role)) {
    return params.homeOrganizationId;
  }

  if (!isOperatorRole(params.role)) {
    return params.homeOrganizationId;
  }

  const cookieOrgId = await readActiveOrgCookie();
  if (!cookieOrgId) return null;

  if (isPlatformStaffRole(params.role) && !params.assignedOrganizationIds.includes(cookieOrgId)) {
    return null;
  }

  const organization = await db.organization.findFirst({
    where: {
      id: cookieOrgId,
      isActive: true,
      ...(isSuperAdminRole(params.role)
        ? {}
        : isProviderBoundRole(params.role) && params.serviceProviderId
          ? {
              serviceProviderId: params.serviceProviderId,
              serviceProvider: { isActive: true },
            }
          : { id: "__none__" }),
    },
    select: { id: true },
  });
  return organization?.id ?? null;
}

export const getOptionalSession = cache(async (): Promise<AppSession | null> => {
  const session = await getAuthSession();

  if (!session?.user) return null;

  const dbUser = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      role: true,
      branchId: true,
      organizationId: true,
      serviceProviderId: true,
      isActive: true,
      email: true,
      serviceProvider: { select: { isActive: true } },
      orgAssignments: { select: { organizationId: true } },
    },
  });

  if (!dbUser || dbUser.isActive === false) {
    return null;
  }

  const role = (dbUser.role as AppSession["role"]) ?? USER_ROLES.STAFF;
  const homeOrganizationId = dbUser.organizationId ?? null;
  const serviceProviderId = dbUser.serviceProviderId ?? null;
  const assignedOrganizationIds = dbUser.orgAssignments.map((row) => row.organizationId);

  if (isProviderBoundRole(role)) {
    if (!serviceProviderId || !dbUser.serviceProvider?.isActive) {
      return null;
    }
  }

  if (isTenantRole(role)) {
    if (!homeOrganizationId) return null;
    const organization = await db.organization.findFirst({
      where: { id: homeOrganizationId },
      select: {
        isActive: true,
        serviceProvider: { select: { isActive: true } },
      },
    });
    if (!organization?.isActive || !organization.serviceProvider?.isActive) {
      return null;
    }
  }

  const organizationId = await resolveActiveOrganizationId({
    role,
    homeOrganizationId,
    serviceProviderId,
    assignedOrganizationIds,
  });

  return {
    userId: session.user.id,
    role,
    branchId: dbUser.branchId ?? null,
    organizationId,
    homeOrganizationId,
    serviceProviderId,
    assignedOrganizationIds,
    email: dbUser.email,
  };
});

export const getRequiredSession = cache(async (): Promise<AppSession> => {
  const session = await getOptionalSession();

  if (!session) {
    throw new Error("UNAUTHORIZED");
  }

  return session;
});

/** Freeze checks used by leakage tests; cookie resolution is separate. */
export async function isUserSessionAllowed(userId: string): Promise<boolean> {
  const dbUser = await db.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      organizationId: true,
      serviceProviderId: true,
      isActive: true,
      serviceProvider: { select: { isActive: true } },
    },
  });
  if (!dbUser || dbUser.isActive === false) return false;

  const role = dbUser.role;
  if (isProviderBoundRole(role)) {
    return Boolean(dbUser.serviceProviderId && dbUser.serviceProvider?.isActive);
  }
  if (isTenantRole(role)) {
    if (!dbUser.organizationId) return false;
    const organization = await db.organization.findFirst({
      where: { id: dbUser.organizationId },
      select: { isActive: true, serviceProvider: { select: { isActive: true } } },
    });
    return Boolean(organization?.isActive && organization.serviceProvider?.isActive);
  }
  return isSuperAdminRole(role);
}
