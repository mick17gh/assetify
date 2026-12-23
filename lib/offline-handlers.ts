import { db } from "@/lib/db";
import { createMaintenanceSchema } from "@/lib/validation/maintenance";
import { createMovementSchema } from "@/lib/validation/movement";
import { updateAssetSchema } from "@/lib/validation/asset";
import { parseOptionalCuid } from "@/lib/validation/helpers";
import { syncReplacementForAsset } from "@/lib/replacement-service";
import { syncRemindersForAsset } from "@/lib/reminder-service";
import { assertCategoryInOrg, assertLocationInOrg, assertUserInOrg, assertVendorInOrg } from "@/lib/scoping";

export type OfflineOperation = {
  type: string;
  payload: Record<string, unknown>;
};

type ReplayContext = {
  organizationId: string;
  userId: string;
};

export async function replayOfflineOperations(operations: OfflineOperation[], context: ReplayContext) {
  const results: Array<{ type: string; ok: boolean; error?: string }> = [];

  for (const op of operations) {
    try {
      switch (op.type) {
        case "movement.create": {
          const parsed = createMovementSchema.safeParse(op.payload);
          if (!parsed.success) throw new Error("Invalid movement payload");

          const asset = await db.asset.findFirst({
            where: { id: parsed.data.assetId, organizationId: context.organizationId },
            select: {
              id: true,
              branchId: true,
              roomId: true,
              shelfId: true,
              custodianId: true,
            },
          });
          if (!asset) throw new Error("Asset not found");
          await assertLocationInOrg({
            organizationId: context.organizationId,
            branchId: parseOptionalCuid(parsed.data.toBranchId) ?? asset.branchId,
            roomId: parseOptionalCuid(parsed.data.toRoomId),
            shelfId: parseOptionalCuid(parsed.data.toShelfId),
          });
          await assertUserInOrg(parseOptionalCuid(parsed.data.toCustodianId), context.organizationId);

          await db.assetMovement.create({
            data: {
              assetId: asset.id,
              fromBranchId: asset.branchId,
              toBranchId: parseOptionalCuid(parsed.data.toBranchId),
              fromRoomId: asset.roomId,
              toRoomId: parseOptionalCuid(parsed.data.toRoomId),
              fromShelfId: asset.shelfId,
              toShelfId: parseOptionalCuid(parsed.data.toShelfId),
              fromCustodianId: asset.custodianId,
              toCustodianId: parseOptionalCuid(parsed.data.toCustodianId),
              movementType: parsed.data.movementType,
              transferReason: parsed.data.transferReason,
              note: parsed.data.note,
              movedByUserId: context.userId,
            },
          });
          await db.asset.update({
            where: { id: asset.id },
            data: {
              branchId: parseOptionalCuid(parsed.data.toBranchId) ?? asset.branchId,
              roomId: parseOptionalCuid(parsed.data.toRoomId),
              shelfId: parseOptionalCuid(parsed.data.toShelfId),
              custodianId: parseOptionalCuid(parsed.data.toCustodianId),
              ...(parsed.data.movementType === "STAFF_ASSIGNMENT"
                ? {
                    assignmentType: parsed.data.assignmentType || null,
                    expectedReturnDate: parsed.data.expectedReturnDate ? new Date(parsed.data.expectedReturnDate) : null,
                  }
                : {}),
            },
          });
          if (parsed.data.movementType === "STAFF_ASSIGNMENT" && parsed.data.toCustodianId) {
            const deferred = parsed.data.acknowledgementDeferred === "true";
            if (deferred || !parsed.data.acknowledgementMethod) {
              await db.assignmentAcknowledgement.create({
                data: {
                  assetId: asset.id,
                  userId: parsed.data.toCustodianId,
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
                  userId: parsed.data.toCustodianId,
                  status: "ACCEPTED",
                  method: parsed.data.acknowledgementMethod,
                  acceptedAt: new Date(),
                  note: parsed.data.acknowledgementNote?.trim() || "Accepted",
                },
              });
            }
          }
          results.push({ type: op.type, ok: true });
          break;
        }
        case "maintenance.create": {
          const parsed = createMaintenanceSchema.safeParse(op.payload);
          if (!parsed.success) throw new Error("Invalid maintenance payload");

          const asset = await db.asset.findFirst({
            where: { id: parsed.data.assetId, organizationId: context.organizationId },
            select: { id: true },
          });
          if (!asset) throw new Error("Asset not found");

          await db.maintenanceRecord.create({
            data: {
              assetId: asset.id,
              description: parsed.data.description,
              notes: parsed.data.notes?.trim() || null,
              serviceDate: new Date(parsed.data.serviceDate),
              cost: parsed.data.cost ? parsed.data.cost : null,
              vendorName: parsed.data.vendorName?.trim() || null,
              nextServiceDate: parsed.data.nextServiceDate ? new Date(parsed.data.nextServiceDate) : null,
              reportedDate: parsed.data.reportedDate ? new Date(parsed.data.reportedDate) : null,
              sentDate: parsed.data.sentDate ? new Date(parsed.data.sentDate) : null,
              actualReturnDate: parsed.data.actualReturnDate ? new Date(parsed.data.actualReturnDate) : null,
              warrantyClaim: parsed.data.warrantyClaim === "true",
              repairOutcome: parsed.data.repairOutcome || null,
              status: parsed.data.status,
            },
          });
          results.push({ type: op.type, ok: true });
          break;
        }
        case "asset.profile.update":
        case "asset.update": {
          const parsed = updateAssetSchema.safeParse(op.payload);
          if (!parsed.success) throw new Error("Invalid asset profile payload");

          await assertCategoryInOrg(parsed.data.categoryId, context.organizationId);
          await assertVendorInOrg(parseOptionalCuid(parsed.data.vendorId), context.organizationId);
          await assertUserInOrg(parseOptionalCuid(parsed.data.custodianId), context.organizationId);
          await assertLocationInOrg({
            organizationId: context.organizationId,
            branchId: parsed.data.branchId,
            departmentId: parseOptionalCuid(parsed.data.departmentId),
            roomId: parseOptionalCuid(parsed.data.roomId),
            shelfId: parseOptionalCuid(parsed.data.shelfId),
          });

          const update = await db.asset.updateMany({
            where: {
              id: parsed.data.assetId,
              organizationId: context.organizationId,
            },
            data: {
              name: parsed.data.name,
              description: parsed.data.description?.trim() || null,
              categoryId: parsed.data.categoryId,
              branchId: parsed.data.branchId,
              departmentId: parseOptionalCuid(parsed.data.departmentId),
              roomId: parseOptionalCuid(parsed.data.roomId),
              shelfId: parseOptionalCuid(parsed.data.shelfId),
              vendorId: parseOptionalCuid(parsed.data.vendorId),
              custodianId: parseOptionalCuid(parsed.data.custodianId),
              purchaseCost: parsed.data.purchaseCost,
              warrantyExpiryDate: parsed.data.warrantyExpiryDate ? new Date(parsed.data.warrantyExpiryDate) : null,
            },
          });
          if (update.count === 0) throw new Error("Asset not found");
          await syncReplacementForAsset(parsed.data.assetId);
          await syncRemindersForAsset(parsed.data.assetId);
          results.push({ type: op.type, ok: true });
          break;
        }
        default:
          results.push({ type: op.type, ok: false, error: "Unsupported operation type" });
      }
    } catch (error) {
      results.push({
        type: op.type,
        ok: false,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return results;
}
