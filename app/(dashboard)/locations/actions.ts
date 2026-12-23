"use server";

import { failValidation, type ActionResult } from "@/lib/action-result";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  APP_ROUTES,
  ERROR_MESSAGES,
  MOVEMENT_TYPE,
  PERMISSION_KEYS,
  USER_ROLES,
} from "@/constants";
import { assertPermission, canAccessBranch } from "@/lib/permissions";
import { getRequiredSession } from "@/lib/session";
import { writeAuditLog } from "@/lib/audit";
import { createMovementSchema } from "@/lib/validation/movement";
import { parseOptionalCuid } from "@/lib/validation/helpers";
import { requireOrganizationId } from "@/lib/scoping";
import { isOrgWideRole } from "@/lib/roles";

export async function createAssetMovementAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.LOCATION_UPDATE);

  const parsed = createMovementSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const asset = await db.asset.findFirst({
    where: { id: parsed.data.assetId, organizationId: requireOrganizationId(session) },
    include: { room: true, shelf: true },
  });
  if (!asset) throw new Error("Asset not found.");

  if (!canAccessBranch(session.role, session.branchId, asset.branchId)) {
    throw new Error(ERROR_MESSAGES.FORBIDDEN);
  }

  const nextBranchId = parseOptionalCuid(parsed.data.toBranchId);
  const nextRoomId = parseOptionalCuid(parsed.data.toRoomId);
  const nextShelfId = parseOptionalCuid(parsed.data.toShelfId);
  const nextCustodianId = parseOptionalCuid(parsed.data.toCustodianId);
  const nextDepartmentId = parseOptionalCuid(parsed.data.toDepartmentId);

  let resolvedBranchId = asset.branchId;
  let resolvedRoomId = asset.roomId;
  let resolvedShelfId = asset.shelfId;
  let resolvedCustodianId = asset.custodianId;
  let resolvedDepartmentId = asset.departmentId;

  if (nextBranchId) {
    const branch = await db.branch.findFirst({
      where: { id: nextBranchId, organizationId: requireOrganizationId(session) },
      select: { id: true },
    });
    if (!branch) throw new Error("Target branch not found.");
    if (!canAccessBranch(session.role, session.branchId, branch.id)) {
      throw new Error(ERROR_MESSAGES.FORBIDDEN);
    }
  }

  if (nextRoomId) {
    const room = await db.room.findFirst({
      where: {
        id: nextRoomId,
        branch: { organizationId: requireOrganizationId(session) },
      },
      select: { id: true, branchId: true },
    });
    if (!room) throw new Error("Target room not found.");
    resolvedRoomId = room.id;
    resolvedBranchId = room.branchId;
    resolvedShelfId = null;
  }

  if (nextShelfId) {
    const shelf = await db.shelf.findFirst({
      where: {
        id: nextShelfId,
        room: { branch: { organizationId: requireOrganizationId(session) } },
      },
      select: { id: true, roomId: true, room: { select: { branchId: true } } },
    });
    if (!shelf) throw new Error("Target shelf not found.");
    resolvedShelfId = shelf.id;
    resolvedRoomId = shelf.roomId;
    resolvedBranchId = shelf.room.branchId;
  }

  if (nextDepartmentId) {
    const department = await db.department.findFirst({
      where: {
        id: nextDepartmentId,
        branch: { organizationId: requireOrganizationId(session) },
      },
      select: { id: true, branchId: true },
    });
    if (!department) throw new Error("Target department not found.");
    if (!canAccessBranch(session.role, session.branchId, department.branchId)) {
      throw new Error(ERROR_MESSAGES.FORBIDDEN);
    }
    resolvedDepartmentId = department.id;
    resolvedBranchId = department.branchId;
  }

  if (nextCustodianId) {
    const custodian = await db.user.findFirst({
      where: { id: nextCustodianId, organizationId: requireOrganizationId(session) },
      select: { id: true },
    });
    if (!custodian) throw new Error("Target custodian not found.");
    resolvedCustodianId = custodian.id;
  }

  switch (parsed.data.movementType) {
    case MOVEMENT_TYPE.BRANCH_TRANSFER: {
      if (!nextBranchId) throw new Error("Target branch is required.");
      resolvedBranchId = nextBranchId;
      resolvedRoomId = null;
      resolvedShelfId = null;
      break;
    }
    case MOVEMENT_TYPE.STORAGE_TRANSFER: {
      if (nextBranchId) resolvedBranchId = nextBranchId;
      break;
    }
    case MOVEMENT_TYPE.ROOM_TRANSFER: {
      if (!nextRoomId) throw new Error("Target room is required.");
      break;
    }
    case MOVEMENT_TYPE.SHELF_TRANSFER: {
      if (!nextShelfId) throw new Error("Target shelf is required.");
      break;
    }
    case MOVEMENT_TYPE.STAFF_ASSIGNMENT: {
      if (!nextCustodianId) throw new Error("Target custodian is required.");
      break;
    }
    case MOVEMENT_TYPE.DEPARTMENT_TRANSFER: {
      if (!nextDepartmentId) throw new Error("Target department is required.");
      break;
    }
  }

  await db.assetMovement.create({
    data: {
      assetId: asset.id,
      movementType: parsed.data.movementType,
      fromBranchId: asset.branchId,
      toBranchId: resolvedBranchId,
      fromRoomId: asset.roomId,
      toRoomId: resolvedRoomId,
      fromShelfId: asset.shelfId,
      toShelfId: resolvedShelfId,
      fromCustodianId: asset.custodianId,
      toCustodianId: resolvedCustodianId,
      fromDepartmentId: asset.departmentId,
      toDepartmentId: resolvedDepartmentId,
      note: parsed.data.note?.trim() || null,
      transferReason: parsed.data.transferReason,
      movedByUserId: session.userId,
    },
  });

  const assignmentUpdate =
    parsed.data.movementType === MOVEMENT_TYPE.STAFF_ASSIGNMENT
      ? {
          assignmentType: parsed.data.assignmentType || null,
          expectedReturnDate: parsed.data.expectedReturnDate ? new Date(parsed.data.expectedReturnDate) : null,
        }
      : {};

  await db.asset.update({
    where: { id: asset.id },
    data: {
      branchId: resolvedBranchId,
      roomId: resolvedRoomId,
      shelfId: resolvedShelfId,
      custodianId: resolvedCustodianId,
      departmentId: resolvedDepartmentId,
      ...assignmentUpdate,
    },
  });

  if (parsed.data.movementType === MOVEMENT_TYPE.STAFF_ASSIGNMENT && resolvedCustodianId) {
    const deferred = parsed.data.acknowledgementDeferred === "true";
    if (deferred || !parsed.data.acknowledgementMethod) {
      await db.assignmentAcknowledgement.create({
        data: {
          assetId: asset.id,
          userId: resolvedCustodianId,
          status: "PENDING",
          method: null,
          acceptedAt: null,
          note: "Awaiting assignee acceptance",
        },
      });
    } else {
      await db.assignmentAcknowledgement.create({
        data: {
          assetId: asset.id,
          userId: resolvedCustodianId,
          status: "ACCEPTED",
          method: parsed.data.acknowledgementMethod,
          acceptedAt: new Date(),
          note:
            parsed.data.acknowledgementMethod === "SIGNATURE"
              ? parsed.data.acknowledgementNote?.trim() || null
              : parsed.data.acknowledgementMethod === "CHECKBOX"
                ? "Accepted by checkbox"
                : "Accepted by PIN",
        },
      });
    }
  }

  await writeAuditLog({
    actorUserId: session.userId,
    organizationId: session.organizationId,
    branchId: isOrgWideRole(session.role) ? resolvedBranchId : session.branchId,
    action: "asset.movement.create",
    entityType: "AssetMovement",
    entityId: asset.id,
    metadata: {
      movementType: parsed.data.movementType,
      changes: [
        { field: "branchId", from: asset.branchId, to: resolvedBranchId },
        { field: "roomId", from: asset.roomId, to: resolvedRoomId },
        { field: "shelfId", from: asset.shelfId, to: resolvedShelfId },
        { field: "departmentId", from: asset.departmentId, to: resolvedDepartmentId },
        { field: "custodianId", from: asset.custodianId, to: resolvedCustodianId },
      ].filter((change) => String(change.from ?? "") !== String(change.to ?? "")),
    },
  });

  revalidatePath(APP_ROUTES.LOCATIONS);
  revalidatePath(APP_ROUTES.REPORTS);
  revalidatePath(APP_ROUTES.SCAN);
  revalidatePath(`/assets/${asset.id}`);
}
