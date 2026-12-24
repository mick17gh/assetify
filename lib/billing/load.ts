import { BILLING_CUSTOMER_TYPE, INVOICE_STATUS } from "@/constants";
import { db } from "@/lib/db";
import { assignDirectBilledPackageIfMissing } from "@/lib/billing/accounts";
import { getPriceCatalog } from "@/lib/billing/catalog";
import { toMoney } from "@/lib/billing/money";
import { quoteDirectSubscription, quoteProviderSubscription, type BillingQuote } from "@/lib/billing/quote";
import { countBillableAssets, countBillableAssetsByOrgIds, countActiveProviderOrganizations, countActiveProviderOrganizationsByIds } from "@/lib/billing/usage";

export async function quoteBillingAccount(accountId: string): Promise<{
  account: NonNullable<Awaited<ReturnType<typeof loadAccount>>>;
  quote: BillingQuote;
}> {
  const account = await loadAccount(accountId);
  if (!account) throw new Error("Billing account was not found.");
  const catalog = await getPriceCatalog();

  if (account.customerType === BILLING_CUSTOMER_TYPE.PROVIDER) {
    const usageCount = account.serviceProviderId
      ? await countActiveProviderOrganizations(account.serviceProviderId)
      : 0;
    return {
      account,
      quote: quoteProviderSubscription({
        catalog: catalog.rates,
        cycle: account.cycle,
        activeOrgCount: usageCount,
        overrideFirstOrgMonthly: account.overrideFirstOrgMonthly == null ? null : toMoney(account.overrideFirstOrgMonthly),
        overrideExtraOrgMonthly: account.overrideExtraOrgMonthly == null ? null : toMoney(account.overrideExtraOrgMonthly),
      }),
    };
  }

  const billedPackageId = await assignDirectBilledPackageIfMissing(account);
  const usageCount = account.organizationId ? await countBillableAssets(account.organizationId) : 0;
  return {
    account: { ...account, packageId: billedPackageId ?? account.packageId },
    quote: quoteDirectSubscription({
      catalog: catalog.rates,
      cycle: account.cycle,
      assetCount: usageCount,
      packages: catalog.packages,
      billedPackageId: billedPackageId ?? account.packageId,
      customMonthlyFee: account.customMonthlyFee == null ? null : toMoney(account.customMonthlyFee),
    }),
  };
}

async function loadAccount(accountId: string) {
  return db.billingAccount.findUnique({
    where: { id: accountId },
    include: {
      serviceProvider: { select: { id: true, name: true, isDirectHost: true } },
      organization: { select: { id: true, name: true, serviceProvider: { select: { name: true, isDirectHost: true } } } },
      package: { select: { id: true, name: true } },
    },
  });
}

export async function quoteAccounts(
  accounts: Array<{
    id: string;
    customerType: string;
    cycle: "MONTHLY" | "ANNUAL";
    serviceProviderId: string | null;
    organizationId: string | null;
    packageId: string | null;
    customMonthlyFee: unknown;
    overrideFirstOrgMonthly: unknown;
    overrideExtraOrgMonthly: unknown;
  }>,
) {
  const catalog = await getPriceCatalog();
  const providerIds = accounts.map((item) => item.serviceProviderId).filter((id): id is string => Boolean(id));
  const orgIds = accounts.map((item) => item.organizationId).filter((id): id is string => Boolean(id));
  const [orgCounts, assetCounts] = await Promise.all([
    countActiveProviderOrganizationsByIds(providerIds),
    countBillableAssetsByOrgIds(orgIds),
  ]);

  const billedPackageIds = new Map<string, string | null>();
  for (const account of accounts) {
    if (account.customerType !== BILLING_CUSTOMER_TYPE.PROVIDER) {
      billedPackageIds.set(account.id, await assignDirectBilledPackageIfMissing(account));
    }
  }

  return new Map(
    accounts.map((account) => {
      if (account.customerType === BILLING_CUSTOMER_TYPE.PROVIDER) {
        return [
          account.id,
          quoteProviderSubscription({
            catalog: catalog.rates,
            cycle: account.cycle,
            activeOrgCount: orgCounts.get(account.serviceProviderId ?? "") ?? 0,
            overrideFirstOrgMonthly:
              account.overrideFirstOrgMonthly == null ? null : toMoney(account.overrideFirstOrgMonthly),
            overrideExtraOrgMonthly:
              account.overrideExtraOrgMonthly == null ? null : toMoney(account.overrideExtraOrgMonthly),
          }),
        ] as const;
      }
      return [
        account.id,
        quoteDirectSubscription({
          catalog: catalog.rates,
          cycle: account.cycle,
          assetCount: assetCounts.get(account.organizationId ?? "") ?? 0,
          packages: catalog.packages,
          billedPackageId: billedPackageIds.get(account.id) ?? account.packageId,
          customMonthlyFee: account.customMonthlyFee == null ? null : toMoney(account.customMonthlyFee),
        }),
      ] as const;
    }),
  );
}

export async function getProviderBillingView(serviceProviderId: string) {
  const account = await db.billingAccount.findUnique({
    where: { serviceProviderId },
    include: {
      serviceProvider: { select: { id: true, name: true } },
      invoices: {
        where: { status: { in: [INVOICE_STATUS.ISSUED, INVOICE_STATUS.PAID] } },
        orderBy: { createdAt: "desc" },
        include: { lines: true },
      },
    },
  });
  if (!account) return null;
  const quoted = await quoteBillingAccount(account.id);
  return { ...quoted, invoices: account.invoices };
}

export async function getDirectOrgBillingView(organizationId: string) {
  const account = await db.billingAccount.findUnique({
    where: { organizationId },
    include: {
      organization: { select: { id: true, name: true } },
      package: { select: { id: true, name: true } },
      invoices: {
        where: { status: { in: [INVOICE_STATUS.ISSUED, INVOICE_STATUS.PAID] } },
        orderBy: { createdAt: "desc" },
        include: { lines: true },
      },
    },
  });
  if (!account) return null;
  const quoted = await quoteBillingAccount(account.id);
  return { ...quoted, invoices: account.invoices };
}

export async function organizationHasDirectBilling(organizationId: string | null | undefined) {
  if (!organizationId) return false;
  const account = await db.billingAccount.findUnique({
    where: { organizationId },
    select: { customerType: true },
  });
  return account?.customerType === BILLING_CUSTOMER_TYPE.DIRECT;
}
