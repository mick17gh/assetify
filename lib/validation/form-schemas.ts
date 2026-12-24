import { createAssetSchema, completeAssetOnboardingSchema, acceptAcknowledgementSchema, periodDepreciationRunSchema, updateAssetDepreciationSchema, updateAssetSchema, updateAssetStatusSchema } from "./asset";
import { createAssetRequestSchema, fulfillAssetRequestSchema, reviewAssetRequestSchema } from "./asset-request";
import { signInSchema, forgotPasswordSchema, resetPasswordSchema } from "./auth";
import { createBranchSchema, updateBranchSchema } from "./branch";
import { assignOfficerSchema, campaignFormSchema, verifyAssetSchema } from "./campaign";
import { createCategorySchema, updateCategorySchema } from "./category";
import { createDepartmentSchema, updateDepartmentSchema } from "./department";
import { depreciationPolicySchema, updateDepreciationPolicySchema } from "./depreciation";
import { createDocumentSchema, updateDocumentSchema } from "./document";
import { reportExceptionSchema, transitionExceptionSchema } from "./exception";
import { createConditionFlagSchema, createMaintenanceSchema, updateMaintenanceSchema } from "./maintenance";
import { createMovementSchema } from "./movement";
import {
  createOperatorSchema,
  createPlatformStaffSchema,
  enrollOrganizationSchema,
  enrollServiceProviderSchema,
  switchOrganizationSchema,
} from "./organization-enroll";
import {
  featureSettingsSchema,
  reminderSettingsSchema,
  replacementPolicySchema,
  updateOrganizationSchema,
  updateReplacementPolicySchema,
} from "./policy";
import { createRegionSchema, updateRegionSchema } from "./region";
import { acknowledgeDisposalSchema } from "./replacement";
import { createRoomSchema, updateRoomSchema } from "./room";
import { createShelfSchema, updateShelfSchema } from "./shelf";
import { createUserSchema, updateUserSchema } from "./user";
import { createVendorSchema, updateVendorSchema } from "./vendor";
import { extraChargeSchema, updateBillingAccountSchema, updatePriceCatalogSchema, upsertPricePackageSchema } from "./billing";
import { healthAssessmentSchema } from "./health-check";
import { recordDisposalSchema } from "./disposal";
import { z } from "zod";

export const workOrderSchema = z.object({
  assetId: z.string().min(1),
  description: z.string().trim().min(1, "Work order description is required.").max(2000),
  dueDate: z.string().optional().or(z.literal("")),
});

export const recommendDisposalSchema = z.object({
  assetId: z.string().min(1),
  condition: z.string().min(1, "Condition is required."),
  recommendedAction: z.string().trim().min(2),
  reason: z.string().trim().min(3),
});

export const FORM_SCHEMAS = {
  createAsset: createAssetSchema,
  updateAsset: updateAssetSchema,
  updateAssetStatus: updateAssetStatusSchema,
  updateAssetDepreciation: updateAssetDepreciationSchema,
  completeOnboarding: completeAssetOnboardingSchema,
  acceptAcknowledgement: acceptAcknowledgementSchema,
  periodDepreciation: periodDepreciationRunSchema,
  createAssetRequest: createAssetRequestSchema,
  reviewAssetRequest: reviewAssetRequestSchema,
  fulfillAssetRequest: fulfillAssetRequestSchema,
  signIn: signInSchema,
  forgotPassword: forgotPasswordSchema,
  resetPassword: resetPasswordSchema,
  createBranch: createBranchSchema,
  updateBranch: updateBranchSchema,
  campaignForm: campaignFormSchema,
  assignOfficer: assignOfficerSchema,
  verifyAsset: verifyAssetSchema,
  healthAssessment: healthAssessmentSchema,
  createCategory: createCategorySchema,
  updateCategory: updateCategorySchema,
  createDepartment: createDepartmentSchema,
  updateDepartment: updateDepartmentSchema,
  createDepreciationPolicy: depreciationPolicySchema,
  updateDepreciationPolicy: updateDepreciationPolicySchema,
  createDocument: createDocumentSchema,
  updateDocument: updateDocumentSchema,
  reportException: reportExceptionSchema,
  transitionException: transitionExceptionSchema,
  createMaintenance: createMaintenanceSchema,
  updateMaintenance: updateMaintenanceSchema,
  createConditionFlag: createConditionFlagSchema,
  createMovement: createMovementSchema,
  enrollOrganization: enrollOrganizationSchema,
  enrollServiceProvider: enrollServiceProviderSchema,
  createOperator: createOperatorSchema,
  createPlatformStaff: createPlatformStaffSchema,
  switchOrganization: switchOrganizationSchema,
  updateOrganization: updateOrganizationSchema,
  reminderSettings: reminderSettingsSchema,
  featureSettings: featureSettingsSchema,
  replacementPolicy: replacementPolicySchema,
  updateReplacementPolicy: updateReplacementPolicySchema,
  createRegion: createRegionSchema,
  updateRegion: updateRegionSchema,
  acknowledgeDisposal: acknowledgeDisposalSchema,
  createRoom: createRoomSchema,
  updateRoom: updateRoomSchema,
  createShelf: createShelfSchema,
  updateShelf: updateShelfSchema,
  createUser: createUserSchema,
  updateUser: updateUserSchema,
  createVendor: createVendorSchema,
  updateVendor: updateVendorSchema,
  recordDisposal: recordDisposalSchema,
  workOrder: workOrderSchema,
  recommendDisposal: recommendDisposalSchema,
  updatePriceCatalog: updatePriceCatalogSchema,
  upsertPricePackage: upsertPricePackageSchema,
  updateBillingAccount: updateBillingAccountSchema,
  extraCharge: extraChargeSchema,
} as const;

export type FormSchemaName = keyof typeof FORM_SCHEMAS;
