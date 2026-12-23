"use server";

import { failValidation, type ActionResult } from "@/lib/action-result";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { APP_ROUTES, ERROR_MESSAGES, PERMISSION_KEYS, USER_ROLES } from "@/constants";
import { assertPermission } from "@/lib/permissions";
import { getRequiredSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";
import { createUserSchema, deleteUserSchema, updateUserSchema, userStatusSchema } from "@/lib/validation/user";
import { parseOptionalCuid } from "@/lib/validation/helpers";
import { requireOrganizationId } from "@/lib/scoping";
import { assertUserRoleScope } from "@/lib/role-invariants";
import { Prisma } from "@/lib/generated/prisma/client";

function isUserDeleteBlockedByHistory(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2003" || error.code === "P2014") return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return /foreign key constraint|RESTRICT setting|23503|23001/i.test(message);
}

async function requireManagedTenantUser(userId: string, organizationId: string) {
  const user = await db.user.findFirst({
    where: { id: userId, organizationId },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  if (!user) throw new Error("User not found.");
  return user;
}

async function assertNotLastActiveAdmin(params: {
  organizationId: string;
  role: string;
  isActive: boolean;
  nextActive?: boolean;
}) {
  if (params.role !== USER_ROLES.ADMIN || !params.isActive) return;
  if (params.nextActive === true) return;
  const activeAdmins = await db.user.count({
    where: { organizationId: params.organizationId, role: USER_ROLES.ADMIN, isActive: true },
  });
  if (activeAdmins <= 1) throw new Error("Keep at least one active Admin.");
}

export async function createUserAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.USER_MANAGE);

  const raw = Object.fromEntries(formData.entries());
  const parsed = createUserSchema.safeParse(raw);
  if (!parsed.success) return failValidation(parsed.error);

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const branchId = parseOptionalCuid(parsed.data.branchId);
  const organizationId = requireOrganizationId(session);
  if (branchId) {
    const branch = await db.branch.findFirst({ where: { id: branchId, organizationId } });
    if (!branch) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  }

  assertUserRoleScope({
    role: parsed.data.role,
    organizationId,
    serviceProviderId: null,
  });

  const user = await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      emailVerified: true,
      role: parsed.data.role,
      branchId: branchId ?? null,
      organizationId,
      serviceProviderId: null,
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

  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: session.organizationId,
    action: "user.create",
    entityType: "User",
    entityId: user.id,
    metadata: { email: user.email, role: user.role },
  });

  revalidatePath(APP_ROUTES.USERS);
}

export async function updateUserAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.USER_MANAGE);

  const parsed = updateUserSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const branchId = parseOptionalCuid(parsed.data.branchId);
  const organizationId = requireOrganizationId(session);
  assertUserRoleScope({
    role: parsed.data.role,
    organizationId,
    serviceProviderId: null,
  });

  await db.user.updateMany({
    where: { id: parsed.data.id, organizationId },
    data: {
      name: parsed.data.name,
      role: parsed.data.role,
      branchId: branchId ?? null,
      isActive: parsed.data.isActive,
      serviceProviderId: null,
    },
  });

  revalidatePath(APP_ROUTES.USERS);
}

export async function sendUserPasswordResetAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.USER_MANAGE);

  const userId = String(formData.get("userId") ?? "");
  const user = await db.user.findFirst({
    where: { id: userId, organizationId: requireOrganizationId(session) },
  });
  if (!user) throw new Error("User not found.");

  // Password reset is triggered by the user via forgot-password flow; admin can share credentials on create.
  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: session.organizationId,
    action: "user.password_reset_requested",
    entityType: "User",
    entityId: user.id,
    metadata: { email: user.email },
  });
}

export async function setUserStatusAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.USER_MANAGE);
  const parsed = userStatusSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = requireOrganizationId(session);
  if (parsed.data.userId === session.userId) {
    throw new Error("You cannot deactivate your own account.");
  }

  const user = await requireManagedTenantUser(parsed.data.userId, organizationId);
  const nextActive = parsed.data.isActive === "true";
  await assertNotLastActiveAdmin({
    organizationId,
    role: user.role,
    isActive: user.isActive,
    nextActive,
  });

  await db.user.update({
    where: { id: user.id },
    data: { isActive: nextActive },
  });
  await writeAuditLog({
    actorUserId: session.userId,
    organizationId,
    action: nextActive ? "user.activate" : "user.deactivate",
    entityType: "User",
    entityId: user.id,
    metadata: { email: user.email, role: user.role },
  });
  revalidatePath(APP_ROUTES.USERS);
  revalidatePath(APP_ROUTES.STAFF);
}

export async function deleteUserAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.USER_MANAGE);
  const parsed = deleteUserSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const organizationId = requireOrganizationId(session);
  if (parsed.data.userId === session.userId) {
    throw new Error("You cannot delete your own account.");
  }

  const user = await requireManagedTenantUser(parsed.data.userId, organizationId);
  await assertNotLastActiveAdmin({
    organizationId,
    role: user.role,
    isActive: user.isActive,
  });

  const assignedAssets = await db.asset.count({
    where: { organizationId, custodianId: user.id },
  });
  if (assignedAssets > 0) {
    throw new Error("Cannot delete a user who still has assigned assets. Deactivate the account instead.");
  }

  try {
    await db.user.delete({ where: { id: user.id } });
  } catch (error) {
    if (isUserDeleteBlockedByHistory(error)) {
      throw new Error("Cannot delete a user with activity history. Deactivate the account instead.");
    }
    throw error;
  }

  await writeAuditLog({
    actorUserId: session.userId,
    organizationId,
    action: "user.delete",
    entityType: "User",
    entityId: user.id,
    metadata: { email: user.email, role: user.role },
  });
  revalidatePath(APP_ROUTES.USERS);
  revalidatePath(APP_ROUTES.STAFF);
}
