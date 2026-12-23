"use server";

import { failValidation, type ActionResult } from "@/lib/action-result";
import { formDataToRecord } from "@/lib/form-data";
import { assignOfficerSchema, campaignFormSchema, verifyAssetSchema } from "@/lib/validation/campaign";
import { revalidatePath } from "next/cache";
import { uploadAssetFileToSpaces } from "@/lib/storage/spaces";
import { redirect } from "next/navigation";
import { CAMPAIGN_STATUS, PERMISSION_KEYS, VERIFICATION_OUTCOME } from "@/constants";
import {
  activateCampaign,
  changeCampaignStatus,
  getCampaignForOrg,
  recordVerification,
} from "@/lib/campaign-service";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import type { CampaignStatus, VerificationOutcome } from "@/lib/generated/prisma/client";
import { assertPermission } from "@/lib/permissions";
import { requireOrganizationId } from "@/lib/scoping";
import { getRequiredSession } from "@/lib/session";

function parseDate(value: FormDataEntryValue | null, label: string) {
  const raw = String(value ?? "");
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (!raw || Number.isNaN(date.getTime())) throw new Error(`${label} is required.`);
  return date;
}

export async function createCampaignAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.ASSET_WRITE);
  const organizationId = requireOrganizationId(session);
  const parsed = campaignFormSchema.safeParse(formDataToRecord(formData));
  if (!parsed.success) return failValidation(parsed.error);
  const startDate = parseDate(parsed.data.startDate, "Start date");
  const endDate = parseDate(parsed.data.endDate, "End date");

  const campaign = await db.verificationCampaign.create({
    data: {
      organizationId,
      name: parsed.data.name,
      description: parsed.data.description?.trim() || null,
      startDate,
      endDate,
      branchIds: parsed.data.branchIds,
      departmentIds: parsed.data.departmentIds,
      categoryIds: parsed.data.categoryIds,
      createdById: session.userId,
    },
  });

  await writeAuditLog({
    actorUserId: session.userId,
    organizationId,
    action: "campaign.create",
    entityType: "VerificationCampaign",
    entityId: campaign.id,
  });

  revalidatePath("/campaigns");
  redirect(`/campaigns/${campaign.id}`);
}

export async function updateCampaignAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.ASSET_WRITE);
  const organizationId = requireOrganizationId(session);
  const parsed = campaignFormSchema.safeParse(formDataToRecord(formData));
  if (!parsed.success) return failValidation(parsed.error);
  const campaignId = parsed.data.campaignId ?? String(formData.get("campaignId") ?? "");
  const campaign = await getCampaignForOrg(campaignId, organizationId);
  if (!campaign) throw new Error("Campaign not found.");
  if (campaign.status !== CAMPAIGN_STATUS.DRAFT) throw new Error("Only a draft campaign can be edited.");

  const startDate = parseDate(parsed.data.startDate, "Start date");
  const endDate = parseDate(parsed.data.endDate, "End date");

  await db.verificationCampaign.update({
    where: { id: campaignId },
    data: {
      name: parsed.data.name,
      description: parsed.data.description?.trim() || null,
      startDate,
      endDate,
      branchIds: parsed.data.branchIds,
      departmentIds: parsed.data.departmentIds,
      categoryIds: parsed.data.categoryIds,
    },
  });

  await writeAuditLog({
    actorUserId: session.userId,
    organizationId,
    action: "campaign.update",
    entityType: "VerificationCampaign",
    entityId: campaignId,
  });
  revalidatePath(`/campaigns/${campaignId}`);
}

export async function assignOfficerAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.ASSET_WRITE);
  const organizationId = requireOrganizationId(session);
  const parsed = assignOfficerSchema.safeParse(formDataToRecord(formData));
  if (!parsed.success) return failValidation(parsed.error);
  const campaignId = parsed.data.campaignId;
  const userId = parsed.data.userId;
  const branchId = parsed.data.branchId?.trim() ? parsed.data.branchId : null;
  const campaign = await getCampaignForOrg(campaignId, organizationId);
  if (!campaign) throw new Error("Campaign not found.");
  if (campaign.status !== CAMPAIGN_STATUS.DRAFT) throw new Error("Officers can only be assigned while the campaign is a draft.");

  const user = await db.user.findFirst({ where: { id: userId, organizationId }, select: { id: true } });
  if (!user) throw new Error("Officer not found.");
  if (branchId) {
    const branch = await db.branch.findFirst({ where: { id: branchId, organizationId }, select: { id: true } });
    if (!branch) throw new Error("Branch not found.");
  }

  const duplicate = await db.campaignAssignment.findFirst({
    where: { campaignId, userId, branchId },
  });
  if (duplicate) throw new Error("That officer is already assigned.");

  await db.campaignAssignment.create({ data: { campaignId, userId, branchId } });
  await writeAuditLog({
    actorUserId: session.userId,
    organizationId,
    action: "campaign.assign",
    entityType: "VerificationCampaign",
    entityId: campaignId,
    metadata: { userId, branchId },
  });
  revalidatePath(`/campaigns/${campaignId}`);
}

export async function removeOfficerAction(formData: FormData) {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.ASSET_WRITE);
  const organizationId = requireOrganizationId(session);
  const campaignId = String(formData.get("campaignId") ?? "");
  const assignmentId = String(formData.get("assignmentId") ?? "");
  const campaign = await getCampaignForOrg(campaignId, organizationId);
  if (!campaign || campaign.status !== CAMPAIGN_STATUS.DRAFT) throw new Error("Officers can only be changed while the campaign is a draft.");

  await db.campaignAssignment.deleteMany({ where: { id: assignmentId, campaignId } });
  await writeAuditLog({
    actorUserId: session.userId,
    organizationId,
    action: "campaign.unassign",
    entityType: "VerificationCampaign",
    entityId: campaignId,
    metadata: { assignmentId },
  });
  revalidatePath(`/campaigns/${campaignId}`);
}

export async function activateCampaignAction(formData: FormData) {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.ASSET_WRITE);
  const campaignId = String(formData.get("campaignId") ?? "");
  await activateCampaign(campaignId, session);
  revalidatePath("/campaigns");
  revalidatePath(`/campaigns/${campaignId}`);
}

export async function changeCampaignStatusAction(formData: FormData) {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.ASSET_WRITE);
  const campaignId = String(formData.get("campaignId") ?? "");
  const status = String(formData.get("status") ?? "") as CampaignStatus;
  await changeCampaignStatus(campaignId, session, status);
  revalidatePath("/campaigns");
  revalidatePath(`/campaigns/${campaignId}`);
}

export async function verifyAssetAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.ASSET_WRITE);
  const parsed = verifyAssetSchema.safeParse(formDataToRecord(formData));
  if (!parsed.success) return failValidation(parsed.error);
  const campaignId = parsed.data.campaignId;
  const outcome = parsed.data.outcome as VerificationOutcome;
  const assetId = parsed.data.assetId?.trim() ? parsed.data.assetId : null;
  let photoUrl: string | null = null;
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0 && assetId) {
    const uploaded = await uploadAssetFileToSpaces(assetId, photo, "photos");
    photoUrl = uploaded.publicUrl;
  }

  await recordVerification({
    campaignId,
    session,
    outcome,
    assetId,
    exceptionType: parsed.data.exceptionType || null,
    locationNote: parsed.data.locationNote ?? "",
    notes: parsed.data.notes ?? "",
    unregisteredLabel: parsed.data.unregisteredLabel ?? "",
    notFoundReason: parsed.data.notFoundReason || null,
    lastKnownLocation: parsed.data.lastKnownLocation ?? "",
    photoUrl,
    unregisteredAsset:
      outcome === VERIFICATION_OUTCOME.UNREGISTERED
        ? {
            ain: (parsed.data.ain ?? "").trim().toUpperCase(),
            serialNumber: (parsed.data.serialNumber ?? "").trim(),
            name: (parsed.data.name ?? "").trim(),
            branchId: parsed.data.branchId ?? "",
            categoryId: parsed.data.categoryId ?? "",
            manufacturer: parsed.data.manufacturer ?? "",
            modelName: parsed.data.modelName ?? "",
            existingAssetNumber: parsed.data.existingAssetNumber ?? "",
          }
        : null,
  });

  revalidatePath("/campaigns");
  revalidatePath(`/campaigns/${campaignId}`);
  revalidatePath("/exceptions");
  revalidatePath("/dashboard");
}
