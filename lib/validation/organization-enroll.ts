import { z } from "zod";
import { ORGANIZATION_INDUSTRY, ORGANIZATION_TYPE } from "@/constants";
import { enumFromConst } from "./helpers";

export const enrollOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(160),
  organizationType: enumFromConst(ORGANIZATION_TYPE).optional().or(z.literal("")),
  industry: enumFromConst(ORGANIZATION_INDUSTRY).optional().or(z.literal("")),
  primaryContactName: z.string().max(120).optional(),
  contactEmail: z.string().email().optional().or(z.literal("")),
  contactPhone: z.string().max(32).optional(),
  address: z.string().max(240).optional(),
  branchName: z.string().trim().min(2).max(120),
  branchCode: z.string().trim().min(2).max(32),
  adminName: z.string().trim().min(2).max(120),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(8).max(128),
});

export const switchOrganizationSchema = z.object({
  organizationId: z.string().cuid(),
});

export const organizationStatusSchema = z.object({
  organizationId: z.string().cuid(),
  isActive: z.enum(["true", "false"]),
});

export const createOperatorSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.string().email(),
    password: z.string().min(8).max(128),
    role: z.enum(["SUPER_ADMIN", "PLATFORM_ADMIN"]),
    serviceProviderId: z.string().trim().min(1).optional().or(z.literal("")),
  })
  .superRefine((value, ctx) => {
    if (value.role === "PLATFORM_ADMIN" && !value.serviceProviderId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["serviceProviderId"],
        message: "Select a service provider for this Platform Admin.",
      });
    }
    if (value.role === "SUPER_ADMIN" && value.serviceProviderId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["serviceProviderId"],
        message: "Super Admin accounts stay unbound to a service provider.",
      });
    }
  });

export const enrollServiceProviderSchema = z.object({
  name: z.string().trim().min(2).max(160),
  primaryContactName: z.string().trim().max(120).optional().or(z.literal("")),
  contactEmail: z.string().email().optional().or(z.literal("")),
  contactPhone: z.string().max(32).optional().or(z.literal("")),
  adminName: z.string().trim().min(2).max(120),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(8).max(128),
});

export const serviceProviderStatusSchema = z.object({
  serviceProviderId: z.string().trim().min(1),
  isActive: z.enum(["true", "false"]),
});

export const operatorStatusSchema = z.object({
  userId: z.string().trim().min(1),
  isActive: z.enum(["true", "false"]),
});

export const createPlatformStaffSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export const assignStaffOrganizationsSchema = z.object({
  userId: z.string().trim().min(1),
  organizationIds: z.array(z.string().trim().min(1)).default([]),
});
