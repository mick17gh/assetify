import { BILLING_CYCLE, BILLING_CUSTOMER_TYPE } from "@/constants";
import { applyAnnualAmount, toMoney } from "@/lib/billing/money";

export type CatalogRates = {
  currency: string;
  annualDiscountPercent: number;
  providerFirstOrgMonthly: number;
  providerExtraOrgMonthly: number;
  providerFirstOnboarding: number;
  providerExtraOrgOnboarding: number;
  directOnboarding: number;
};

export type CatalogPackage = {
  id: string;
  name: string;
  slug: string;
  minAssets: number;
  maxAssets: number | null;
  monthlyFee: number;
  isCustom: boolean;
  sortOrder: number;
  isActive: boolean;
};

export type QuoteLine = {
  description: string;
  quantity: number;
  unitAmount: number;
  amount: number;
};

export type BillingQuote = {
  customerType: (typeof BILLING_CUSTOMER_TYPE)[keyof typeof BILLING_CUSTOMER_TYPE];
  cycle: (typeof BILLING_CYCLE)[keyof typeof BILLING_CYCLE];
  currency: string;
  usageCount: number;
  monthlyAmount: number | null;
  periodAmount: number | null;
  packageId: string | null;
  packageName: string | null;
  billedPackageId: string | null;
  upgradeDue: boolean;
  customRequired: boolean;
  lines: QuoteLine[];
};

export function matchPackage(packages: CatalogPackage[], assetCount: number): CatalogPackage | null {
  const active = packages
    .filter((item) => item.isActive)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.minAssets - b.minAssets);
  return (
    active.find((item) => assetCount >= item.minAssets && (item.maxAssets == null || assetCount <= item.maxAssets)) ??
    null
  );
}

export function quoteProviderSubscription(input: {
  catalog: CatalogRates;
  cycle: BillingQuote["cycle"];
  activeOrgCount: number;
  overrideFirstOrgMonthly?: number | null;
  overrideExtraOrgMonthly?: number | null;
}): BillingQuote {
  const firstFee = toMoney(input.overrideFirstOrgMonthly ?? input.catalog.providerFirstOrgMonthly);
  const extraFee = toMoney(input.overrideExtraOrgMonthly ?? input.catalog.providerExtraOrgMonthly);
  const extraCount = Math.max(0, input.activeOrgCount - 1);
  const lines: QuoteLine[] = [];

  if (input.activeOrgCount >= 1) {
    lines.push({
      description: "First organization",
      quantity: 1,
      unitAmount: firstFee,
      amount: firstFee,
    });
  }
  if (extraCount > 0) {
    lines.push({
      description: "Additional organizations",
      quantity: extraCount,
      unitAmount: extraFee,
      amount: toMoney(extraCount * extraFee),
    });
  }

  const monthlyAmount = toMoney(lines.reduce((sum, line) => sum + line.amount, 0));
  const periodAmount =
    input.cycle === BILLING_CYCLE.ANNUAL
      ? applyAnnualAmount(monthlyAmount, input.catalog.annualDiscountPercent)
      : monthlyAmount;

  return {
    customerType: BILLING_CUSTOMER_TYPE.PROVIDER,
    cycle: input.cycle,
    currency: input.catalog.currency,
    usageCount: input.activeOrgCount,
    monthlyAmount,
    periodAmount,
    packageId: null,
    packageName: null,
    billedPackageId: null,
    upgradeDue: false,
    customRequired: false,
    lines:
      input.cycle === BILLING_CYCLE.ANNUAL
        ? [
            {
              description: `Annual subscription (${input.catalog.annualDiscountPercent}% discount)`,
              quantity: 1,
              unitAmount: periodAmount,
              amount: periodAmount,
            },
          ]
        : lines,
  };
}

export function quoteDirectSubscription(input: {
  catalog: CatalogRates;
  cycle: BillingQuote["cycle"];
  assetCount: number;
  packages: CatalogPackage[];
  billedPackageId?: string | null;
  customMonthlyFee?: number | null;
}): BillingQuote {
  const matched = matchPackage(input.packages, input.assetCount);
  const customRequired = Boolean(matched?.isCustom && input.customMonthlyFee == null);
  const monthlyAmount = !matched
    ? null
    : matched.isCustom
      ? input.customMonthlyFee == null
        ? null
        : toMoney(input.customMonthlyFee)
      : toMoney(matched.monthlyFee);
  const periodAmount =
    monthlyAmount == null
      ? null
      : input.cycle === BILLING_CYCLE.ANNUAL
        ? applyAnnualAmount(monthlyAmount, input.catalog.annualDiscountPercent)
        : monthlyAmount;
  const upgradeDue = Boolean(input.billedPackageId && matched && input.billedPackageId !== matched.id);

  return buildDirectQuote({
    input,
    matched,
    customRequired,
    monthlyAmount,
    periodAmount,
    upgradeDue,
  });
}

function buildDirectQuote(params: {
  input: {
    catalog: CatalogRates;
    cycle: BillingQuote["cycle"];
    assetCount: number;
    billedPackageId?: string | null;
  };
  matched: CatalogPackage | null;
  customRequired: boolean;
  monthlyAmount: number | null;
  periodAmount: number | null;
  upgradeDue: boolean;
}): BillingQuote {
  const { input, matched, customRequired, monthlyAmount, periodAmount, upgradeDue } = params;

  const lines: QuoteLine[] =
    monthlyAmount == null || periodAmount == null
      ? []
      : [
          {
            description:
              input.cycle === BILLING_CYCLE.ANNUAL
                ? `${matched?.name ?? "Direct"} annual subscription (${input.catalog.annualDiscountPercent}% discount)`
                : `${matched?.name ?? "Direct"} monthly subscription`,
            quantity: 1,
            unitAmount: periodAmount,
            amount: periodAmount,
          },
        ];

  return {
    customerType: BILLING_CUSTOMER_TYPE.DIRECT,
    cycle: input.cycle,
    currency: input.catalog.currency,
    usageCount: input.assetCount,
    monthlyAmount,
    periodAmount,
    packageId: matched?.id ?? null,
    packageName: matched?.name ?? null,
    billedPackageId: input.billedPackageId ?? null,
    upgradeDue,
    customRequired,
    lines,
  };
}

export function validatePackageBands(
  packages: Array<Pick<CatalogPackage, "name" | "minAssets" | "maxAssets" | "isActive">>,
): string | null {
  const active = packages
    .filter((item) => item.isActive)
    .slice()
    .sort((a, b) => a.minAssets - b.minAssets || (a.maxAssets ?? Number.POSITIVE_INFINITY) - (b.maxAssets ?? Number.POSITIVE_INFINITY));

  if (active.length === 0) return "Keep at least one active package.";
  if (active[0]!.minAssets !== 0) return "Active packages must start at 0 assets.";

  for (let index = 0; index < active.length; index += 1) {
    const current = active[index]!;
    const next = active[index + 1];
    if (current.maxAssets != null && current.maxAssets < current.minAssets) {
      return `${current.name} has a maximum below its minimum.`;
    }
    if (current.maxAssets == null) {
      if (next) return `${current.name} is open-ended and must be the last active package.`;
      continue;
    }
    if (!next) return "The last active package must be open-ended so every asset count is covered.";
    if (next.minAssets <= current.maxAssets) return `${current.name} overlaps ${next.name}.`;
    if (next.minAssets !== current.maxAssets + 1) return `Gap between ${current.name} and ${next.name}.`;
  }

  return null;
}

export function readSnapshotPackageId(snapshot: unknown): string | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const packageId = (snapshot as { packageId?: unknown }).packageId;
  return typeof packageId === "string" && packageId ? packageId : null;
}

export function readSnapshotPreviousPackageId(snapshot: unknown): string | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const packageId = (snapshot as { previousPackageId?: unknown }).previousPackageId;
  return typeof packageId === "string" && packageId ? packageId : null;
}

export function quoteOnboarding(input: {
  catalog: CatalogRates;
  kind: "PROVIDER_FIRST" | "PROVIDER_EXTRA" | "DIRECT";
  organizationName?: string;
}): { currency: string; amount: number; line: QuoteLine } {
  const amount =
    input.kind === "PROVIDER_FIRST"
      ? toMoney(input.catalog.providerFirstOnboarding)
      : input.kind === "PROVIDER_EXTRA"
        ? toMoney(input.catalog.providerExtraOrgOnboarding)
        : toMoney(input.catalog.directOnboarding);
  const description =
    input.kind === "PROVIDER_FIRST"
      ? "Onboarding: service provider + first organization"
      : input.kind === "PROVIDER_EXTRA"
        ? `Onboarding: additional organization${input.organizationName ? ` (${input.organizationName})` : ""}`
        : `Onboarding: direct organization${input.organizationName ? ` (${input.organizationName})` : ""}`;
  return {
    currency: input.catalog.currency,
    amount,
    line: { description, quantity: 1, unitAmount: amount, amount },
  };
}

export function snapshotCatalog(catalog: CatalogRates, extra?: Record<string, unknown>) {
  return { ...catalog, ...extra, snapshottedAt: new Date().toISOString() };
}
