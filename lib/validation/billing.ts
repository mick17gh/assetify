import { z } from "zod";
import { BILLING_ACCOUNT_STATUS, BILLING_CYCLE } from "@/constants";
import { enumFromConst } from "./helpers";

const money = z.coerce.number().min(0).max(1_000_000);
const checkboxFlag = z
  .union([
    z.enum(["true", "false"]),
    z.literal(""),
    z.array(z.union([z.enum(["true", "false"]), z.literal("")])),
  ])
  .optional()
  .transform((value) => (Array.isArray(value) ? (value[value.length - 1] ?? "") : value));
const optionalMoney = z
  .union([z.literal(""), z.coerce.number().min(0).max(1_000_000)])
  .optional()
  .transform((value) => (value === "" || value == null ? null : value));

export const updatePriceCatalogSchema = z.object({
  currency: z.string().trim().min(3).max(8),
  annualDiscountPercent: z.coerce.number().min(0).max(100),
  providerFirstOrgMonthly: money,
  providerExtraOrgMonthly: money,
  providerFirstOnboarding: money,
  providerExtraOrgOnboarding: money,
  directOnboarding: money,
});

export const upsertPricePackageSchema = z.object({
  id: z.string().trim().optional().or(z.literal("")),
  name: z.string().trim().min(2).max(80),
  minAssets: z.coerce.number().int().min(0).max(10_000_000),
  maxAssets: z
    .union([z.literal(""), z.coerce.number().int().min(0).max(10_000_000)])
    .optional()
    .transform((value) => (value === "" || value == null ? null : value)),
  monthlyFee: money,
  isCustom: checkboxFlag,
  isActive: checkboxFlag,
});

export const updateBillingAccountSchema = z.object({
  billingAccountId: z.string().trim().min(1),
  cycle: enumFromConst(BILLING_CYCLE),
  status: enumFromConst(BILLING_ACCOUNT_STATUS),
  customMonthlyFee: optionalMoney,
  overrideFirstOrgMonthly: optionalMoney,
  overrideExtraOrgMonthly: optionalMoney,
});

export const billingAccountIdSchema = z.object({
  billingAccountId: z.string().trim().min(1),
});

export const invoiceIdSchema = z.object({
  invoiceId: z.string().trim().min(1),
});

export const extraChargeSchema = z.object({
  billingAccountId: z.string().trim().min(1),
  description: z.string().trim().min(2).max(200),
  amount: money,
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});
