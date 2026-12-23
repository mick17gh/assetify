"use server";

import { failValidation, type ActionResult } from "@/lib/action-result";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { APP_ROUTES, ERROR_MESSAGES, ORGANIZATION_INDUSTRY, ORGANIZATION_TYPE, PERMISSION_KEYS } from "@/constants";
import { assertPermission } from "@/lib/permissions";
import { getRequiredSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";
import { createBranchSchema, deleteBranchSchema, updateBranchSchema } from "@/lib/validation/branch";
import { createRegionSchema, deleteRegionSchema, updateRegionSchema } from "@/lib/validation/region";
import { createCategorySchema, deleteCategorySchema, updateCategorySchema } from "@/lib/validation/category";
import { createVendorSchema, deleteVendorSchema, updateVendorSchema } from "@/lib/validation/vendor";
import {
  createDepartmentSchema,
  deleteDepartmentSchema,
  updateDepartmentSchema,
} from "@/lib/validation/department";
import { createRoomSchema, deleteRoomSchema, updateRoomSchema } from "@/lib/validation/room";
import { createShelfSchema, deleteShelfSchema, updateShelfSchema } from "@/lib/validation/shelf";
import {
  deleteReplacementPolicySchema,
  featureSettingsSchema,
  reminderSettingsSchema,
  replacementPolicySchema,
  updateOrganizationSchema,
  updateReplacementPolicySchema,
} from "@/lib/validation/policy";
import {
  deleteDepreciationPolicySchema,
  depreciationPolicySchema,
  updateDepreciationPolicySchema,
} from "@/lib/validation/depreciation";
import { periodDepreciationRunSchema } from "@/lib/validation/asset";
import { postPeriodDepreciationRun } from "@/lib/depreciation-period";
import { assertBranchInOrg } from "@/lib/scoping";

function orgId(session: Awaited<ReturnType<typeof getRequiredSession>>) {
  if (!session.organizationId) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  return session.organizationId;
}

// --- Organization ---
export async function updateOrganizationAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = updateOrganizationSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const type = parsed.data.organizationType;
  const industry = parsed.data.industry;
  if (type && !Object.values(ORGANIZATION_TYPE).includes(type as (typeof ORGANIZATION_TYPE)[keyof typeof ORGANIZATION_TYPE])) {
    throw new Error(ERROR_MESSAGES.INVALID_INPUT);
  }
  if (industry && !Object.values(ORGANIZATION_INDUSTRY).includes(industry as (typeof ORGANIZATION_INDUSTRY)[keyof typeof ORGANIZATION_INDUSTRY])) {
    throw new Error(ERROR_MESSAGES.INVALID_INPUT);
  }

  try {
    await db.organization.update({
      where: { id: orgId(session) },
      data: {
        name: parsed.data.name,
        maintenanceCostThresholdPercent: parsed.data.maintenanceCostThresholdPercent,
        organizationType: type ? (type as never) : null,
        industry: industry || null,
        primaryContactName: parsed.data.primaryContactName || null,
        contactEmail: parsed.data.contactEmail || null,
        contactPhone: parsed.data.contactPhone || null,
        address: parsed.data.address || null,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, fieldErrors: { name: "An organization with this name already exists for this service provider." } };
    }
    throw error;
  }
  revalidatePath(APP_ROUTES.SETTINGS_ORGANIZATION);
}

export async function updateReminderSettingsAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = reminderSettingsSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organization = await db.organization.findUnique({ where: { id: orgId(session) } });
  const current = (organization?.settings as Record<string, unknown> | null) ?? {};
  const reminders = (current.reminders as Record<string, number> | undefined) ?? {};

  await db.organization.update({
    where: { id: orgId(session) },
    data: {
      settings: {
        ...current,
        reminders: { ...reminders, [parsed.data.reminderType]: parsed.data.daysBefore },
      } as Prisma.InputJsonValue,
    },
  });
  revalidatePath(APP_ROUTES.SETTINGS_REMINDERS);
}

export async function updateFeatureSettingsAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = featureSettingsSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organization = await db.organization.findUnique({ where: { id: orgId(session) } });
  const current = (organization?.settings as Record<string, unknown> | null) ?? {};
  const features = (current.features as Record<string, boolean> | undefined) ?? {};

  await db.organization.update({
    where: { id: orgId(session) },
    data: {
      settings: {
        ...current,
        features: {
          ...features,
          qrLocationScanning: parsed.data.qrLocationScanning,
        },
      } as Prisma.InputJsonValue,
    },
  });
  revalidatePath(APP_ROUTES.SETTINGS_FEATURES);
}

// --- Branches ---
export async function createBranchAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = createBranchSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  const region = await db.region.findFirst({ where: { id: parsed.data.regionId, organizationId } });
  if (!region) throw new Error("Region not found.");

  await db.branch.create({
    data: { ...parsed.data, address: parsed.data.address || null, organizationId },
  });
  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: session.organizationId,
    action: "branch.create",
    entityType: "Branch",
    metadata: { code: parsed.data.code },
  });
  revalidatePath(APP_ROUTES.SETTINGS_BRANCHES);
}

export async function updateBranchAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = updateBranchSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  const region = await db.region.findFirst({ where: { id: parsed.data.regionId, organizationId } });
  if (!region) throw new Error("Region not found.");

  await db.branch.updateMany({
    where: { id: parsed.data.id, organizationId },
    data: {
      name: parsed.data.name,
      code: parsed.data.code,
      address: parsed.data.address || null,
      regionId: parsed.data.regionId,
    },
  });
  revalidatePath(APP_ROUTES.SETTINGS_BRANCHES);
}

export async function deleteBranchAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = deleteBranchSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const counts = await db.branch.findFirst({
    where: { id: parsed.data.id, organizationId: orgId(session) },
    include: { _count: { select: { assets: true, users: true } } },
  });
  if (!counts) throw new Error("Branch not found.");
  if (counts._count.assets || counts._count.users) {
    throw new Error("Cannot delete branch with assigned assets or users.");
  }

  await db.branch.delete({ where: { id: parsed.data.id } });
  revalidatePath(APP_ROUTES.SETTINGS_BRANCHES);
}

export async function createRegionAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = createRegionSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);
  await db.region.create({ data: { name: parsed.data.name, organizationId: orgId(session) } });
  revalidatePath(APP_ROUTES.SETTINGS_REGIONS);
  revalidatePath(APP_ROUTES.SETTINGS_BRANCHES);
}

export async function updateRegionAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = updateRegionSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);
  await db.region.updateMany({
    where: { id: parsed.data.id, organizationId: orgId(session) },
    data: { name: parsed.data.name },
  });
  revalidatePath(APP_ROUTES.SETTINGS_REGIONS);
}

export async function deleteRegionAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = deleteRegionSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);
  const region = await db.region.findFirst({
    where: { id: parsed.data.id, organizationId: orgId(session) },
    include: { _count: { select: { branches: true } } },
  });
  if (!region) throw new Error("Region not found.");
  if (region._count.branches) throw new Error("Cannot delete a region that still has branches.");
  await db.region.delete({ where: { id: region.id } });
  revalidatePath(APP_ROUTES.SETTINGS_REGIONS);
}

// --- Categories ---
export async function createCategoryAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = createCategorySchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await db.category.create({ data: { ...parsed.data, organizationId: orgId(session) } });
  revalidatePath(APP_ROUTES.SETTINGS_CATEGORIES);
}

export async function updateCategoryAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = updateCategorySchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  const existing = await db.category.findFirst({ where: { id: parsed.data.id, organizationId } });
  if (!existing) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  await db.category.update({
    where: { id: parsed.data.id },
    data: {
      name: parsed.data.name,
      replacementYears: parsed.data.replacementYears,
      disposalGraceMonths: parsed.data.disposalGraceMonths,
    },
  });
  revalidatePath(APP_ROUTES.SETTINGS_CATEGORIES);
}

export async function deleteCategoryAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = deleteCategorySchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  const existing = await db.category.findFirst({ where: { id: parsed.data.id, organizationId } });
  if (!existing) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  const count = await db.asset.count({ where: { categoryId: parsed.data.id, organizationId } });
  if (count) throw new Error("Cannot delete category with assets.");

  await db.category.delete({ where: { id: parsed.data.id } });
  revalidatePath(APP_ROUTES.SETTINGS_CATEGORIES);
}

// --- Vendors ---
export async function createVendorAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = createVendorSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await db.vendor.create({
    data: {
      organizationId: orgId(session),
      name: parsed.data.name,
      email: parsed.data.email || null,
      phone: parsed.data.phone || null,
    },
  });
  revalidatePath(APP_ROUTES.SETTINGS_VENDORS);
}

export async function updateVendorAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = updateVendorSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  const existing = await db.vendor.findFirst({ where: { id: parsed.data.id, organizationId } });
  if (!existing) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  await db.vendor.update({
    where: { id: parsed.data.id },
    data: {
      name: parsed.data.name,
      email: parsed.data.email || null,
      phone: parsed.data.phone || null,
    },
  });
  revalidatePath(APP_ROUTES.SETTINGS_VENDORS);
}

export async function deleteVendorAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = deleteVendorSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  const existing = await db.vendor.findFirst({ where: { id: parsed.data.id, organizationId } });
  if (!existing) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  await db.vendor.delete({ where: { id: parsed.data.id } });
  revalidatePath(APP_ROUTES.SETTINGS_VENDORS);
}

// --- Departments / Rooms / Shelves ---
export async function createDepartmentAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = createDepartmentSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await assertBranchInOrg(parsed.data.branchId, orgId(session));
  await db.department.create({ data: parsed.data });
  revalidatePath(APP_ROUTES.SETTINGS_LOCATIONS);
}

export async function updateDepartmentAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = updateDepartmentSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  await assertBranchInOrg(parsed.data.branchId, organizationId);
  const existing = await db.department.findFirst({
    where: { id: parsed.data.id, branch: { organizationId } },
  });
  if (!existing) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  await db.department.update({
    where: { id: parsed.data.id },
    data: { name: parsed.data.name, branchId: parsed.data.branchId },
  });
  revalidatePath(APP_ROUTES.SETTINGS_LOCATIONS);
}

export async function deleteDepartmentAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = deleteDepartmentSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  const existing = await db.department.findFirst({
    where: { id: parsed.data.id, branch: { organizationId } },
  });
  if (!existing) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  const count = await db.asset.count({ where: { departmentId: parsed.data.id, organizationId } });
  if (count) throw new Error("Cannot delete department with assets.");

  await db.department.delete({ where: { id: parsed.data.id } });
  revalidatePath(APP_ROUTES.SETTINGS_LOCATIONS);
}

export async function createRoomAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = createRoomSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await assertBranchInOrg(parsed.data.branchId, orgId(session));
  await db.room.create({ data: parsed.data });
  revalidatePath(APP_ROUTES.SETTINGS_LOCATIONS);
}

export async function updateRoomAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = updateRoomSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  await assertBranchInOrg(parsed.data.branchId, organizationId);
  const existing = await db.room.findFirst({
    where: { id: parsed.data.id, branch: { organizationId } },
  });
  if (!existing) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  await db.room.update({
    where: { id: parsed.data.id },
    data: { name: parsed.data.name, branchId: parsed.data.branchId },
  });
  revalidatePath(APP_ROUTES.SETTINGS_LOCATIONS);
}

export async function deleteRoomAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = deleteRoomSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  const existing = await db.room.findFirst({
    where: { id: parsed.data.id, branch: { organizationId } },
  });
  if (!existing) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  const count = await db.asset.count({ where: { roomId: parsed.data.id, organizationId } });
  if (count) throw new Error("Cannot delete room with assets.");

  await db.room.delete({ where: { id: parsed.data.id } });
  revalidatePath(APP_ROUTES.SETTINGS_LOCATIONS);
}

export async function createShelfAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = createShelfSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const room = await db.room.findFirst({
    where: { id: parsed.data.roomId, branch: { organizationId: orgId(session) } },
  });
  if (!room) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  await db.shelf.create({ data: parsed.data });
  revalidatePath(APP_ROUTES.SETTINGS_LOCATIONS);
}

export async function updateShelfAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = updateShelfSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  const room = await db.room.findFirst({
    where: { id: parsed.data.roomId, branch: { organizationId } },
  });
  if (!room) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  const existing = await db.shelf.findFirst({
    where: { id: parsed.data.id, room: { branch: { organizationId } } },
  });
  if (!existing) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  await db.shelf.update({
    where: { id: parsed.data.id },
    data: { name: parsed.data.name, roomId: parsed.data.roomId },
  });
  revalidatePath(APP_ROUTES.SETTINGS_LOCATIONS);
}

export async function deleteShelfAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = deleteShelfSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = orgId(session);
  const existing = await db.shelf.findFirst({
    where: { id: parsed.data.id, room: { branch: { organizationId } } },
  });
  if (!existing) throw new Error(ERROR_MESSAGES.NOT_FOUND);
  const count = await db.asset.count({ where: { shelfId: parsed.data.id, organizationId } });
  if (count) throw new Error("Cannot delete shelf with assets.");

  await db.shelf.delete({ where: { id: parsed.data.id } });
  revalidatePath(APP_ROUTES.SETTINGS_LOCATIONS);
}

// --- Replacement policies ---
export async function createReplacementPolicyAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = replacementPolicySchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await db.replacementPolicy.create({
    data: { ...parsed.data, organizationId: orgId(session) },
  });
  revalidatePath(APP_ROUTES.SETTINGS_POLICIES);
}

export async function updateReplacementPolicyAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = updateReplacementPolicySchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await db.replacementPolicy.updateMany({
    where: { id: parsed.data.id, organizationId: orgId(session) },
    data: {
      categoryId: parsed.data.categoryId,
      replacementYears: parsed.data.replacementYears,
      disposalGraceMonths: parsed.data.disposalGraceMonths,
    },
  });
  revalidatePath(APP_ROUTES.SETTINGS_POLICIES);
}

export async function deleteReplacementPolicyAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = deleteReplacementPolicySchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await db.replacementPolicy.deleteMany({
    where: { id: parsed.data.id, organizationId: orgId(session) },
  });
  revalidatePath(APP_ROUTES.SETTINGS_POLICIES);
}

// --- Depreciation policies ---
export async function createDepreciationPolicyAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = depreciationPolicySchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await db.depreciationPolicy.create({
    data: {
      categoryId: parsed.data.categoryId,
      method: parsed.data.method,
      usefulLifeYears: parsed.data.usefulLifeYears,
      salvagePercent: parsed.data.salvagePercent,
      decliningRatePercent: parsed.data.decliningRatePercent ?? null,
      organizationId: orgId(session),
    },
  });

  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: session.organizationId,
    action: "depreciation.policy.create",
    entityType: "DepreciationPolicy",
  });

  revalidatePath(APP_ROUTES.SETTINGS_DEPRECIATION);
}

export async function updateDepreciationPolicyAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = updateDepreciationPolicySchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await db.depreciationPolicy.updateMany({
    where: { id: parsed.data.id, organizationId: orgId(session) },
    data: {
      categoryId: parsed.data.categoryId,
      method: parsed.data.method,
      usefulLifeYears: parsed.data.usefulLifeYears,
      salvagePercent: parsed.data.salvagePercent,
      decliningRatePercent: parsed.data.decliningRatePercent ?? null,
    },
  });

  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: session.organizationId,
    action: "depreciation.policy.update",
    entityType: "DepreciationPolicy",
    entityId: parsed.data.id,
  });

  revalidatePath(APP_ROUTES.SETTINGS_DEPRECIATION);
}

export async function deleteDepreciationPolicyAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const parsed = deleteDepreciationPolicySchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  await db.depreciationPolicy.deleteMany({
    where: { id: parsed.data.id, organizationId: orgId(session) },
  });
  revalidatePath(APP_ROUTES.SETTINGS_DEPRECIATION);
}

export async function runPeriodDepreciationAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  if (!session.organizationId) throw new Error(ERROR_MESSAGES.FORBIDDEN);

  const parsed = periodDepreciationRunSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const periodStart = new Date(`${parsed.data.periodStart}T00:00:00.000Z`);
  const periodEnd = new Date(`${parsed.data.periodEnd}T23:59:59.999Z`);
  if (Number.isNaN(periodStart.getTime()) || Number.isNaN(periodEnd.getTime()) || periodEnd < periodStart) {
    throw new Error("Enter a valid period start and end.");
  }

  const result = await postPeriodDepreciationRun({
    organizationId: session.organizationId,
    periodStart,
    periodEnd,
    runByUserId: session.userId,
    notes: parsed.data.notes,
  });

  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: session.organizationId,
    action: "depreciation.run.post",
    entityType: "DepreciationRun",
    entityId: result.runId,
    metadata: {
      lineCount: result.lineCount,
      totalExpense: result.totalExpense,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
    },
  });

  revalidatePath(APP_ROUTES.SETTINGS_DEPRECIATION);
  revalidatePath(APP_ROUTES.REPORTS);
}
