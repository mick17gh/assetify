"use server";

import { failValidation, type ActionResult } from "@/lib/action-result";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { APP_ROUTES, ERROR_MESSAGES, ORGANIZATION_INDUSTRY, ORGANIZATION_TYPE, PERMISSION_KEYS, USER_ROLES } from "@/constants";
import { assertPermission } from "@/lib/permissions";
import { getRequiredSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";
import { writeActiveOrgCookie } from "@/lib/active-org";
import { STARTER_CATEGORIES } from "@/lib/org-catalog";
import {
  assignStaffOrganizationsSchema,
  createOperatorSchema,
  createPlatformStaffSchema,
  enrollOrganizationSchema,
  enrollServiceProviderSchema,
  operatorStatusSchema,
  organizationStatusSchema,
  serviceProviderStatusSchema,
  switchOrganizationSchema,
} from "@/lib/validation/organization-enroll";
import { isOperatorRole, isPlatformAdminRole, isSuperAdminRole } from "@/lib/roles";
import { assertUserRoleScope } from "@/lib/role-invariants";
import { featureSettingsSchema } from "@/lib/validation/policy";
import { getPlatformSettings } from "@/lib/platform-settings";
import { Prisma } from "@/lib/generated/prisma/client";
import { findAccessibleOrganization, requireServiceProviderId } from "@/lib/scoping";

function assertOperator(session: Awaited<ReturnType<typeof getRequiredSession>>) {
  if (!isOperatorRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
}

function uniqueConstraintMessage(error: unknown, fallback: string) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return fallback;
  }
  return null;
}

export async function switchOrganizationAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertOperator(session);
  assertPermission(session.role, PERMISSION_KEYS.ORG_DIRECTORY);
  const parsed = switchOrganizationSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organization = await findAccessibleOrganization(session, parsed.data.organizationId, { activeOnly: true });
  if (!organization) throw new Error("Organization not found or inactive.");

  await writeActiveOrgCookie(organization.id);
  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: organization.id,
    action: "org.switch",
    entityType: "Organization",
    entityId: organization.id,
    metadata: { name: organization.name },
  });
  revalidatePath("/", "layout");
  redirect(APP_ROUTES.DASHBOARD);
}

export async function clearOrganizationAction() {
  const session = await getRequiredSession();
  assertOperator(session);
  await writeActiveOrgCookie(null);
  revalidatePath("/", "layout");
  redirect(APP_ROUTES.ORGANIZATIONS);
}

export async function enrollOrganizationAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  if (!isPlatformAdminRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  assertPermission(session.role, PERMISSION_KEYS.ORG_MANAGE);
  const serviceProviderId = requireServiceProviderId(session);
  const parsed = enrollOrganizationSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const type = parsed.data.organizationType;
  const industry = parsed.data.industry;
  const passwordHash = await bcrypt.hash(parsed.data.adminPassword, 10);
  const platformSettings = (await getPlatformSettings()) as Prisma.InputJsonValue;

  let organization;
  try {
    organization = await db.$transaction(async (tx) => {
      const created = await tx.organization.create({
        data: {
          name: parsed.data.name,
          serviceProviderId,
          organizationType: type && Object.values(ORGANIZATION_TYPE).includes(type as never) ? (type as never) : null,
          industry: industry && Object.values(ORGANIZATION_INDUSTRY).includes(industry as never) ? industry : null,
          primaryContactName: parsed.data.primaryContactName || null,
          contactEmail: parsed.data.contactEmail || null,
          contactPhone: parsed.data.contactPhone || null,
          address: parsed.data.address || null,
          settings: platformSettings,
        },
      });

      const region = await tx.region.create({
        data: { name: "Default", organizationId: created.id },
      });
      const branch = await tx.branch.create({
        data: {
          organizationId: created.id,
          regionId: region.id,
          name: parsed.data.branchName,
          code: parsed.data.branchCode.toUpperCase(),
        },
      });

      await tx.category.createMany({
        data: STARTER_CATEGORIES.map((category) => ({
          organizationId: created.id,
          name: category.name,
          replacementYears: category.replacementYears,
          disposalGraceMonths: category.disposalGraceMonths,
        })),
      });

      assertUserRoleScope({
        role: USER_ROLES.ADMIN,
        organizationId: created.id,
        serviceProviderId: null,
      });
      const admin = await tx.user.create({
        data: {
          name: parsed.data.adminName,
          email: parsed.data.adminEmail,
          emailVerified: true,
          role: USER_ROLES.ADMIN,
          isActive: true,
          branchId: branch.id,
          organizationId: created.id,
          serviceProviderId: null,
        },
      });
      await tx.account.create({
        data: {
          id: randomUUID(),
          accountId: admin.id,
          providerId: "credential",
          userId: admin.id,
          password: passwordHash,
        },
      });

      return created;
    });
  } catch (error) {
    const message = uniqueConstraintMessage(error, "An organization with this name already exists for your service provider.");
    if (message) throw new Error(message);
    throw error;
  }

  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: organization.id,
    action: "org.create",
    entityType: "Organization",
    entityId: organization.id,
    metadata: { name: organization.name, adminEmail: parsed.data.adminEmail, serviceProviderId },
  });

  revalidatePath(APP_ROUTES.ORGANIZATIONS);
}

export async function setOrganizationStatusAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertOperator(session);
  assertPermission(session.role, PERMISSION_KEYS.ORG_MANAGE);
  const parsed = organizationStatusSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organization = await findAccessibleOrganization(session, parsed.data.organizationId);
  if (!organization) throw new Error("Organization not found.");

  await db.organization.update({
    where: { id: organization.id },
    data: { isActive: parsed.data.isActive === "true" },
  });
  if (session.organizationId === organization.id && parsed.data.isActive === "false") {
    await writeActiveOrgCookie(null);
  }
  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: organization.id,
    action: parsed.data.isActive === "true" ? "org.activate" : "org.suspend",
    entityType: "Organization",
    entityId: organization.id,
  });
  revalidatePath(APP_ROUTES.ORGANIZATIONS);
}

export async function deleteOrganizationAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  if (!isSuperAdminRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  assertPermission(session.role, PERMISSION_KEYS.PLATFORM_MANAGE);
  const organizationId = String(formData.get("organizationId") ?? "");
  if (!organizationId) throw new Error(ERROR_MESSAGES.INVALID_INPUT);

  const organization = await findAccessibleOrganization(session, organizationId);
  if (!organization) throw new Error("Organization not found.");

  const [assetCount, userCount] = await Promise.all([
    db.asset.count({ where: { organizationId: organization.id } }),
    db.user.count({ where: { organizationId: organization.id } }),
  ]);
  if (assetCount || userCount) throw new Error("Cannot delete an organization that still has assets or users.");

  await db.organization.delete({ where: { id: organization.id } });
  if (session.organizationId === organization.id) await writeActiveOrgCookie(null);
  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: organization.id,
    action: "org.delete",
    entityType: "Organization",
    entityId: organization.id,
  });
  revalidatePath(APP_ROUTES.ORGANIZATIONS);
  revalidatePath(APP_ROUTES.PLATFORM);
}

async function createOperatorAccount(params: {
  name: string;
  email: string;
  password: string;
  role: "SUPER_ADMIN" | "PLATFORM_ADMIN" | "PLATFORM_STAFF";
  serviceProviderId: string | null;
}) {
  assertUserRoleScope({
    role: params.role,
    organizationId: null,
    serviceProviderId: params.serviceProviderId,
  });
  const passwordHash = await bcrypt.hash(params.password, 10);
  const user = await db.user.create({
    data: {
      name: params.name,
      email: params.email,
      emailVerified: true,
      role: params.role,
      organizationId: null,
      serviceProviderId: params.serviceProviderId,
      isActive: true,
    },
  });
  await db.account.create({
    data: {
      id: randomUUID(),
      accountId: user.id,
      providerId: "credential",
      userId: user.id,
      password: passwordHash,
    },
  });
  return user;
}

export async function createOperatorAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  if (!isSuperAdminRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  assertPermission(session.role, PERMISSION_KEYS.PLATFORM_MANAGE);
  const parsed = createOperatorSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const serviceProviderId =
    parsed.data.role === USER_ROLES.PLATFORM_ADMIN ? parsed.data.serviceProviderId || null : null;
  if (parsed.data.role === USER_ROLES.PLATFORM_ADMIN) {
    if (!serviceProviderId) throw new Error("Select a service provider for this Platform Admin.");
    const provider = await db.serviceProvider.findUnique({
      where: { id: serviceProviderId },
      select: { id: true, isActive: true },
    });
    if (!provider) throw new Error("Service provider was not found.");
    if (!provider.isActive) throw new Error("Assign Platform Admins only to an active service provider.");
  }

  try {
    const user = await createOperatorAccount({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
      role: parsed.data.role,
      serviceProviderId,
    });
    await writeAuditLog({
      actorUserId: session.userId,
      action: "operator.create",
      entityType: "User",
      entityId: user.id,
      metadata: { email: user.email, role: user.role, serviceProviderId },
    });
  } catch (error) {
    const message = uniqueConstraintMessage(error, "An account with this email already exists.");
    if (message) throw new Error(message);
    throw error;
  }
  revalidatePath(APP_ROUTES.PLATFORM);
}

export async function enrollServiceProviderAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  if (!isSuperAdminRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  assertPermission(session.role, PERMISSION_KEYS.PLATFORM_MANAGE);
  const parsed = enrollServiceProviderSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  try {
    const created = await db.$transaction(async (tx) => {
      const provider = await tx.serviceProvider.create({
        data: {
          name: parsed.data.name,
          primaryContactName: parsed.data.primaryContactName || null,
          contactEmail: parsed.data.contactEmail || null,
          contactPhone: parsed.data.contactPhone || null,
        },
      });
      const passwordHash = await bcrypt.hash(parsed.data.adminPassword, 10);
      assertUserRoleScope({
        role: USER_ROLES.PLATFORM_ADMIN,
        organizationId: null,
        serviceProviderId: provider.id,
      });
      const admin = await tx.user.create({
        data: {
          name: parsed.data.adminName,
          email: parsed.data.adminEmail,
          emailVerified: true,
          role: USER_ROLES.PLATFORM_ADMIN,
          organizationId: null,
          serviceProviderId: provider.id,
          isActive: true,
        },
      });
      await tx.account.create({
        data: {
          id: randomUUID(),
          accountId: admin.id,
          providerId: "credential",
          userId: admin.id,
          password: passwordHash,
        },
      });
      return { provider, admin };
    });

    await writeAuditLog({
      actorUserId: session.userId,
      action: "serviceProvider.create",
      entityType: "ServiceProvider",
      entityId: created.provider.id,
      metadata: { name: created.provider.name, adminEmail: created.admin.email },
    });
    await writeAuditLog({
      actorUserId: session.userId,
      action: "operator.create",
      entityType: "User",
      entityId: created.admin.id,
      metadata: { email: created.admin.email, role: created.admin.role, serviceProviderId: created.provider.id },
    });
  } catch (error) {
    const message = uniqueConstraintMessage(
      error,
      "A service provider or Platform Admin with those details already exists.",
    );
    if (message) throw new Error(message);
    throw error;
  }
  revalidatePath(APP_ROUTES.PLATFORM);
}

export async function setServiceProviderStatusAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  if (!isSuperAdminRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  assertPermission(session.role, PERMISSION_KEYS.PLATFORM_MANAGE);
  const parsed = serviceProviderStatusSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const provider = await db.serviceProvider.findUnique({
    where: { id: parsed.data.serviceProviderId },
    select: { id: true, name: true },
  });
  if (!provider) throw new Error("Service provider was not found.");

  await db.serviceProvider.update({
    where: { id: provider.id },
    data: { isActive: parsed.data.isActive === "true" },
  });
  await writeAuditLog({
    actorUserId: session.userId,
    action: parsed.data.isActive === "true" ? "serviceProvider.activate" : "serviceProvider.suspend",
    entityType: "ServiceProvider",
    entityId: provider.id,
    metadata: { name: provider.name },
  });
  revalidatePath(APP_ROUTES.PLATFORM);
}

export async function setOperatorStatusAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  if (!isSuperAdminRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  assertPermission(session.role, PERMISSION_KEYS.PLATFORM_MANAGE);
  const parsed = operatorStatusSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  if (parsed.data.userId === session.userId) {
    throw new Error("You cannot deactivate your own operator account.");
  }

  const operator = await db.user.findFirst({
    where: {
      id: parsed.data.userId,
      role: { in: [USER_ROLES.SUPER_ADMIN, USER_ROLES.PLATFORM_ADMIN, USER_ROLES.PLATFORM_STAFF] },
    },
    select: { id: true, role: true, isActive: true, email: true },
  });
  if (!operator) throw new Error("Operator was not found.");

  const nextActive = parsed.data.isActive === "true";
  if (operator.role === USER_ROLES.SUPER_ADMIN && !nextActive) {
    const activeSuperAdmins = await db.user.count({
      where: { role: USER_ROLES.SUPER_ADMIN, isActive: true },
    });
    if (activeSuperAdmins <= 1) {
      throw new Error("Keep at least one active Super Admin.");
    }
  }

  await db.user.update({
    where: { id: operator.id },
    data: { isActive: nextActive },
  });
  await writeAuditLog({
    actorUserId: session.userId,
    action: nextActive ? "operator.activate" : "operator.deactivate",
    entityType: "User",
    entityId: operator.id,
    metadata: { email: operator.email, role: operator.role },
  });
  revalidatePath(APP_ROUTES.PLATFORM);
}

export async function createPlatformStaffAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  if (!isPlatformAdminRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  assertPermission(session.role, PERMISSION_KEYS.ORG_MANAGE);
  const serviceProviderId = requireServiceProviderId(session);
  const parsed = createPlatformStaffSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const provider = await db.serviceProvider.findUnique({
    where: { id: serviceProviderId },
    select: { id: true, isActive: true },
  });
  if (!provider?.isActive) throw new Error("Create staff only while the service provider is active.");

  try {
    const user = await createOperatorAccount({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
      role: USER_ROLES.PLATFORM_STAFF,
      serviceProviderId,
    });
    await writeAuditLog({
      actorUserId: session.userId,
      action: "operator.create",
      entityType: "User",
      entityId: user.id,
      metadata: { email: user.email, role: user.role, serviceProviderId },
    });
  } catch (error) {
    const message = uniqueConstraintMessage(error, "An account with this email already exists.");
    if (message) throw new Error(message);
    throw error;
  }
  revalidatePath(APP_ROUTES.ORGANIZATIONS);
}

export async function assignStaffOrganizationsAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  if (!isPlatformAdminRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  assertPermission(session.role, PERMISSION_KEYS.ORG_MANAGE);
  const serviceProviderId = requireServiceProviderId(session);

  const organizationIds = formData.getAll("organizationIds").map(String).filter(Boolean);
  const parsed = assignStaffOrganizationsSchema.safeParse({
    userId: String(formData.get("userId") ?? ""),
    organizationIds,
  });
  if (!parsed.success) return failValidation(parsed.error);

  const staff = await db.user.findFirst({
    where: {
      id: parsed.data.userId,
      role: USER_ROLES.PLATFORM_STAFF,
      serviceProviderId,
      organizationId: null,
    },
    select: { id: true, email: true },
  });
  if (!staff) throw new Error("Platform Staff was not found.");

  const allowedOrgs = await db.organization.findMany({
    where: { serviceProviderId, id: { in: parsed.data.organizationIds } },
    select: { id: true },
  });
  if (allowedOrgs.length !== parsed.data.organizationIds.length) {
    throw new Error("Assign only organizations that belong to your service provider.");
  }

  await db.$transaction(async (tx) => {
    await tx.serviceProviderOrgAssignment.deleteMany({ where: { userId: staff.id } });
    if (allowedOrgs.length) {
      await tx.serviceProviderOrgAssignment.createMany({
        data: allowedOrgs.map((org) => ({ userId: staff.id, organizationId: org.id })),
      });
    }
  });

  await writeAuditLog({
    actorUserId: session.userId,
    action: "staff.assign",
    entityType: "User",
    entityId: staff.id,
    metadata: { email: staff.email, organizationIds: allowedOrgs.map((org) => org.id) },
  });
  revalidatePath(APP_ROUTES.ORGANIZATIONS);
}

export async function updatePlatformFeatureDefaultsAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  if (!isSuperAdminRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  assertPermission(session.role, PERMISSION_KEYS.PLATFORM_MANAGE);
  const parsed = featureSettingsSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await db.platformSetting.upsert({
    where: { id: "global" },
    update: {
      settings: { features: { qrLocationScanning: parsed.data.qrLocationScanning } } as Prisma.InputJsonValue,
    },
    create: {
      id: "global",
      settings: { features: { qrLocationScanning: parsed.data.qrLocationScanning } } as Prisma.InputJsonValue,
    },
  });
  revalidatePath(APP_ROUTES.PLATFORM);
}
