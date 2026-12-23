import { redirect } from "next/navigation";
import { Prisma } from "@/lib/generated/prisma/client";
import { APP_ROUTES, ERROR_MESSAGES } from "@/constants";
import type { AppSession } from "@/lib/session";
import {
  isOperatorRole,
  isOrgWideRole,
  isPlatformAdminRole,
  isPlatformStaffRole,
  isProviderBoundRole,
  isSuperAdminRole,
  landingRouteForRole,
} from "@/lib/roles";
import { db } from "@/lib/db";

export function requireOrganizationId(session: AppSession): string {
  if (!session.organizationId) {
    if (isOperatorRole(session.role)) {
      redirect(landingRouteForRole(session.role));
    }
    redirect(APP_ROUTES.SIGN_IN);
  }
  return session.organizationId;
}

export function orgWhere(session: AppSession): { organizationId: string } {
  return { organizationId: requireOrganizationId(session) };
}

export function requireServiceProviderId(session: AppSession): string {
  if (!isProviderBoundRole(session.role) || !session.serviceProviderId) {
    throw new Error(ERROR_MESSAGES.FORBIDDEN);
  }
  return session.serviceProviderId;
}

export function orgDirectoryWhere(session: AppSession): Prisma.OrganizationWhereInput {
  if (isSuperAdminRole(session.role)) {
    return {};
  }
  if (isPlatformAdminRole(session.role)) {
    if (!session.serviceProviderId) {
      return { id: "__none__" };
    }
    return { serviceProviderId: session.serviceProviderId };
  }
  if (isPlatformStaffRole(session.role)) {
    if (!session.serviceProviderId || session.assignedOrganizationIds.length === 0) {
      return { id: "__none__" };
    }
    return {
      serviceProviderId: session.serviceProviderId,
      id: { in: session.assignedOrganizationIds },
    };
  }
  return { id: "__none__" };
}

export async function findAccessibleOrganization(
  session: AppSession,
  organizationId: string,
  options?: { activeOnly?: boolean },
) {
  if (!organizationId) return null;
  return db.organization.findFirst({
    where: {
      AND: [
        { id: organizationId },
        orgDirectoryWhere(session),
        ...(options?.activeOnly ? [{ isActive: true }] : []),
        ...(!isSuperAdminRole(session.role) ? [{ serviceProvider: { isActive: true } }] : []),
      ],
    },
    select: { id: true, name: true, isActive: true, serviceProviderId: true },
  });
}

export function getProviderAssetScopeWhere(
  session: AppSession,
  providerId?: string | null,
): Prisma.AssetWhereInput {
  if (isSuperAdminRole(session.role)) {
    if (providerId) {
      return { organization: { serviceProviderId: providerId } };
    }
    return {};
  }
  if (isPlatformAdminRole(session.role)) {
    if (!session.serviceProviderId) return { id: "__none__" };
    return { organization: { serviceProviderId: session.serviceProviderId } };
  }
  if (isPlatformStaffRole(session.role)) {
    if (!session.serviceProviderId || session.assignedOrganizationIds.length === 0) {
      return { id: "__none__" };
    }
    return {
      organizationId: { in: session.assignedOrganizationIds },
      organization: { serviceProviderId: session.serviceProviderId },
    };
  }
  return { id: "__none__" };
}

export function getAssetScopeWhere(session: AppSession): Prisma.AssetWhereInput {
  const organizationId = requireOrganizationId(session);
  if (isOrgWideRole(session.role)) {
    return { organizationId };
  }
  if (!session.branchId) {
    throw new Error(ERROR_MESSAGES.FORBIDDEN);
  }
  return {
    organizationId,
    branchId: session.branchId,
  };
}

export function getUserScopeWhere(session: AppSession): Prisma.UserWhereInput {
  const organizationId = requireOrganizationId(session);
  if (isOrgWideRole(session.role)) {
    return { organizationId };
  }
  if (!session.branchId) {
    throw new Error(ERROR_MESSAGES.FORBIDDEN);
  }
  return {
    organizationId,
    branchId: session.branchId,
  };
}

export async function assertBranchInOrg(branchId: string, organizationId: string) {
  const branch = await db.branch.findFirst({
    where: { id: branchId, organizationId },
    select: { id: true },
  });
  if (!branch) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  return branch;
}

export async function assertCategoryInOrg(categoryId: string, organizationId: string) {
  const category = await db.category.findFirst({
    where: { id: categoryId, organizationId },
    select: { id: true },
  });
  if (!category) throw new Error("Category was not found in this organization.");
  return category;
}

export async function assertVendorInOrg(vendorId: string | undefined, organizationId: string) {
  if (!vendorId) return null;
  const vendor = await db.vendor.findFirst({
    where: { id: vendorId, organizationId },
    select: { id: true },
  });
  if (!vendor) throw new Error("Vendor was not found in this organization.");
  return vendor;
}

export async function assertUserInOrg(userId: string | undefined, organizationId: string) {
  if (!userId) return null;
  const user = await db.user.findFirst({
    where: { id: userId, organizationId, isActive: true },
    select: { id: true },
  });
  if (!user) throw new Error("User was not found in this organization.");
  return user;
}

export async function assertLocationInOrg(params: {
  organizationId: string;
  branchId?: string | null;
  departmentId?: string | null;
  roomId?: string | null;
  shelfId?: string | null;
}) {
  if (params.branchId) {
    await assertBranchInOrg(params.branchId, params.organizationId);
  }
  if (params.departmentId) {
    const department = await db.department.findFirst({
      where: { id: params.departmentId, branch: { organizationId: params.organizationId } },
      select: { id: true, branchId: true },
    });
    if (!department) throw new Error("Department was not found in this organization.");
    if (params.branchId && department.branchId !== params.branchId) {
      throw new Error("Department does not belong to the selected branch.");
    }
  }
  if (params.roomId) {
    const room = await db.room.findFirst({
      where: { id: params.roomId, branch: { organizationId: params.organizationId } },
      select: { id: true, branchId: true },
    });
    if (!room) throw new Error("Room was not found in this organization.");
    if (params.branchId && room.branchId !== params.branchId) {
      throw new Error("Room does not belong to the selected branch.");
    }
  }
  if (params.shelfId) {
    const shelf = await db.shelf.findFirst({
      where: { id: params.shelfId, room: { branch: { organizationId: params.organizationId } } },
      select: { id: true, roomId: true },
    });
    if (!shelf) throw new Error("Shelf was not found in this organization.");
    if (params.roomId && shelf.roomId !== params.roomId) {
      throw new Error("Shelf does not belong to the selected room.");
    }
  }
}
