export const BILLING_CUSTOMER_TYPE = {
  PROVIDER: "PROVIDER",
  DIRECT: "DIRECT",
} as const;

export const BILLING_CYCLE = {
  MONTHLY: "MONTHLY",
  ANNUAL: "ANNUAL",
} as const;

export const BILLING_ACCOUNT_STATUS = {
  ACTIVE: "ACTIVE",
  PAST_DUE: "PAST_DUE",
  SUSPENDED: "SUSPENDED",
} as const;

export const INVOICE_KIND = {
  ONBOARDING: "ONBOARDING",
  SUBSCRIPTION: "SUBSCRIPTION",
  EXTRA: "EXTRA",
} as const;

export const INVOICE_STATUS = {
  DRAFT: "DRAFT",
  ISSUED: "ISSUED",
  PAID: "PAID",
  VOID: "VOID",
} as const;

export const PRICE_CATALOG_ID = "global";
export const DIRECT_HOST_PROVIDER_NAME = "VortexTM Direct";
export const DIRECT_HOST_PROVIDER_ID = "sp_vortex_direct";

export const NON_BILLABLE_ASSET_STATUSES = ["DISPOSED", "DONATED", "SOLD"] as const;
