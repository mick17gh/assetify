import { INVOICE_KIND, INVOICE_STATUS } from "@/constants";
import { db } from "@/lib/db";
import { loadPriceCatalog } from "@/lib/billing/catalog";
import { ensureDirectBillingAccount, ensureProviderBillingAccount } from "@/lib/billing/accounts";
import { createInvoice } from "@/lib/billing/invoices";
import { quoteOnboarding } from "@/lib/billing/quote";
import { countActiveProviderOrganizations } from "@/lib/billing/usage";
import type { Prisma } from "@/lib/generated/prisma/client";

type CatalogClient = Prisma.TransactionClient | typeof db;

export async function billProviderOnboarding(params: {
  serviceProviderId: string;
  organizationName: string;
  client?: CatalogClient;
}) {
  const client = params.client ?? db;
  const account = await ensureProviderBillingAccount(params.serviceProviderId, client);
  if (!account) return null;
  const catalog = await loadPriceCatalog(client);
  const orgCount = await countActiveProviderOrganizations(params.serviceProviderId, client);
  const quoted = quoteOnboarding({
    catalog: catalog.rates,
    kind: orgCount <= 1 ? "PROVIDER_FIRST" : "PROVIDER_EXTRA",
    organizationName: params.organizationName,
  });
  return createInvoice({
    billingAccountId: account.id,
    kind: INVOICE_KIND.ONBOARDING,
    currency: quoted.currency,
    lines: [quoted.line],
    catalog: catalog.rates,
    status: INVOICE_STATUS.ISSUED,
    extraSnapshot: { onboardingKind: orgCount <= 1 ? "PROVIDER_FIRST" : "PROVIDER_EXTRA" },
    client,
  });
}

export async function billDirectOnboarding(params: {
  organizationId: string;
  organizationName: string;
  client?: CatalogClient;
}) {
  const client = params.client ?? db;
  const account = await ensureDirectBillingAccount(params.organizationId, client);
  const catalog = await loadPriceCatalog(client);
  const quoted = quoteOnboarding({
    catalog: catalog.rates,
    kind: "DIRECT",
    organizationName: params.organizationName,
  });
  return createInvoice({
    billingAccountId: account.id,
    kind: INVOICE_KIND.ONBOARDING,
    currency: quoted.currency,
    lines: [quoted.line],
    catalog: catalog.rates,
    status: INVOICE_STATUS.ISSUED,
    extraSnapshot: { onboardingKind: "DIRECT", packageId: account.packageId },
    client,
  });
}

export async function createProviderBillingAccount(serviceProviderId: string, client: CatalogClient = db) {
  return ensureProviderBillingAccount(serviceProviderId, client);
}
