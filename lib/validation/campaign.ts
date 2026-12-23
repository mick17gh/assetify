import { z } from "zod";
import { EXCEPTION_TYPE, NOT_FOUND_REASON, VERIFICATION_OUTCOME } from "@/constants";
import { entityId, enumFromConst } from "./helpers";

const idList = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value) => {
    if (!value) return [] as string[];
    return (Array.isArray(value) ? value : [value]).map((item) => item.trim()).filter(Boolean);
  });

export const campaignFormSchema = z
  .object({
    campaignId: entityId.optional(),
    name: z.string().trim().min(2, "Enter a campaign name.").max(160),
    description: z.string().max(2000).optional().or(z.literal("")),
    startDate: z.string().min(1, "Start date is required."),
    endDate: z.string().min(1, "End date is required."),
    branchIds: idList,
    departmentIds: idList,
    categoryIds: idList,
    regionFilter: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const start = new Date(`${data.startDate}T00:00:00.000Z`);
    const end = new Date(`${data.endDate}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime())) {
      ctx.addIssue({ code: "custom", message: "Start date is required.", path: ["startDate"] });
    }
    if (Number.isNaN(end.getTime())) {
      ctx.addIssue({ code: "custom", message: "End date is required.", path: ["endDate"] });
    }
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end < start) {
      ctx.addIssue({
        code: "custom",
        message: "The end date must be on or after the start date.",
        path: ["endDate"],
      });
    }
  });

export const assignOfficerSchema = z.object({
  campaignId: entityId,
  userId: entityId,
  branchId: z.string().optional().or(z.literal("")),
});

const optionalText = z.string().max(2000).optional().or(z.literal(""));

export const verifyAssetSchema = z
  .object({
    campaignId: entityId,
    assetId: entityId.optional().or(z.literal("")),
    outcome: enumFromConst(VERIFICATION_OUTCOME),
    exceptionType: enumFromConst(EXCEPTION_TYPE).optional().or(z.literal("")),
    notFoundReason: enumFromConst(NOT_FOUND_REASON).optional().or(z.literal("")),
    lastKnownLocation: optionalText,
    locationNote: optionalText,
    notes: optionalText,
    unregisteredLabel: z.string().max(160).optional().or(z.literal("")),
    ain: z.string().trim().optional().or(z.literal("")),
    name: z.string().trim().optional().or(z.literal("")),
    serialNumber: z.string().trim().optional().or(z.literal("")),
    branchId: z.string().optional().or(z.literal("")),
    categoryId: z.string().optional().or(z.literal("")),
    manufacturer: z.string().max(120).optional().or(z.literal("")),
    modelName: z.string().max(120).optional().or(z.literal("")),
    existingAssetNumber: z.string().max(80).optional().or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    if (data.outcome === VERIFICATION_OUTCOME.NOT_FOUND && !data.notFoundReason) {
      ctx.addIssue({ code: "custom", message: "A reason is required.", path: ["notFoundReason"] });
    }
    if (data.outcome === VERIFICATION_OUTCOME.NOT_FOUND && data.notFoundReason === NOT_FOUND_REASON.OTHER && !data.notes?.trim()) {
      ctx.addIssue({ code: "custom", message: "Add a note when the reason is Other.", path: ["notes"] });
    }
    if (data.outcome === VERIFICATION_OUTCOME.EXCEPTION && !data.exceptionType) {
      ctx.addIssue({ code: "custom", message: "Exception type is required.", path: ["exceptionType"] });
    }
    if (data.outcome === VERIFICATION_OUTCOME.UNREGISTERED) {
      if (!data.ain || data.ain.length < 4) ctx.addIssue({ code: "custom", message: "AIN is required.", path: ["ain"] });
      if (!data.name || data.name.length < 2) ctx.addIssue({ code: "custom", message: "Asset name is required.", path: ["name"] });
      if (!data.serialNumber || data.serialNumber.length < 4) {
        ctx.addIssue({ code: "custom", message: "Serial number is required.", path: ["serialNumber"] });
      }
      if (!data.branchId) ctx.addIssue({ code: "custom", message: "Branch is required.", path: ["branchId"] });
      if (!data.categoryId) ctx.addIssue({ code: "custom", message: "Category is required.", path: ["categoryId"] });
    }
    if (data.outcome !== VERIFICATION_OUTCOME.UNREGISTERED && !data.assetId) {
      ctx.addIssue({ code: "custom", message: "Asset is required.", path: ["assetId"] });
    }
  });
