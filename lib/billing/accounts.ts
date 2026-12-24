import { BILLING_CUSTOMER_TYPE, INVOICE_KIND, INVOICE_STATUS, PRICE_CATALOG_ID } from "@/constants";
import { db } from "@/lib/db";
import { ensurePriceCatalog, serializePackage } from "@/lib/billing/catalog";
import { matchPackage, readSnapshotPackageId } from "@/lib/billing/quote";
import { countBillableAssets } from "@/lib/billing/usage";
import type { Prisma } from "@/lib/generated/prisma/client";

type CatalogClient = Prisma.TransactionClient | typeof db;

export async function ensureProviderBillingAccount(serviceProviderId: string, client: CatalogClient = db) {
  const provider = await client.serviceProvider.findUnique({
    where: { id: serviceProviderId },
    select: { id: true, isDirectHost: true },
  });
  if (!provider || provider.isDirectHost) return null;

  return client.billingAccount.upsert({
    where: { serviceProviderId },
    update: {},
    create: {
      customerType: BILLING_CUSTOMER_TYPE.PROVIDER,
      serviceProviderId,
    },
  });
}

async function resolveInitialDirectPackageId(organizationId: string, client: CatalogClient) {
  await ensurePriceCatalog(client);
  const packages = await client.pricePackage.findMany({
    where: { catalogId: PRICE_CATALOG_ID },
    orderBy: { sortOrder: "asc" },
  });
  const assetCount = await countBillableAssets(organizationId, client);
  return matchPackage(packages.map(serializePackage), assetCount)?.id ?? null;
}

export async function assignDirectBilledPackageIfMissing(
  account: { id: string; organizationId: string | null; packageId: string | null },
  client: CatalogClient = db,
) {
  if (!account.organizationId || account.packageId) return account.packageId;

  const lastIssued = await client.invoice.findFirst({
    where: {
      billingAccountId: account.id,
      kind: INVOICE_KIND.SUBSCRIPTION,
      status: { in: [INVOICE_STATUS.ISSUED, INVOICE_STATUS.PAID] },
    },
    orderBy: { issuedAt: "desc" },
    include: { lines: { select: { catalogSnapshot: true }, take: 1 } },
  });
  const snapshotPackageId = readSnapshotPackageId(lastIssued?.lines[0]?.catalogSnapshot);
  const packageId = snapshotPackageId ?? (await resolveInitialDirectPackageId(account.organizationId, client));
  if (!packageId) return null;

  await client.billingAccount.update({
    where: { id: account.id },
    data: { packageId },
  });
  return packageId;
}

export async function ensureDirectBillingAccount(organizationId: string, client: CatalogClient = db) {
  const account = await client.billingAccount.upsert({
    where: { organizationId },
    update: {},
    create: {
      customerType: BILLING_CUSTOMER_TYPE.DIRECT,
      organizationId,
    },
  });
  const packageId = await assignDirectBilledPackageIfMissing(account, client);
  return { ...account, packageId: packageId ?? account.packageId };
}

export async function backfillBillingAccounts(client: CatalogClient = db) {
  const providers = await client.serviceProvider.findMany({
    where: { isDirectHost: false },
    select: { id: true },
  });
  for (const provider of providers) {
    await ensureProviderBillingAccount(provider.id, client);
  }

  const directOrgs = await client.organization.findMany({
    where: { serviceProvider: { isDirectHost: true } },
    select: { id: true },
  });
  for (const organization of directOrgs) {
    await ensureDirectBillingAccount(organization.id, client);
  }
}
