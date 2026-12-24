import { cache } from "react";
import { DIRECT_HOST_PROVIDER_ID, DIRECT_HOST_PROVIDER_NAME, PRICE_CATALOG_ID } from "@/constants";
import { db } from "@/lib/db";
import { moneyString, toMoney } from "@/lib/billing/money";
import { PRICE_CATALOG_SEED, PRICE_PACKAGE_SEED } from "@/lib/billing/seed-defaults";
import type { CatalogPackage, CatalogRates } from "@/lib/billing/quote";
import type { Prisma } from "@/lib/generated/prisma/client";

type CatalogClient = Prisma.TransactionClient | typeof db;

export function serializeCatalog(row: {
  currency: string;
  annualDiscountPercent: unknown;
  providerFirstOrgMonthly: unknown;
  providerExtraOrgMonthly: unknown;
  providerFirstOnboarding: unknown;
  providerExtraOrgOnboarding: unknown;
  directOnboarding: unknown;
}): CatalogRates {
  return {
    currency: row.currency,
    annualDiscountPercent: toMoney(row.annualDiscountPercent),
    providerFirstOrgMonthly: toMoney(row.providerFirstOrgMonthly),
    providerExtraOrgMonthly: toMoney(row.providerExtraOrgMonthly),
    providerFirstOnboarding: toMoney(row.providerFirstOnboarding),
    providerExtraOrgOnboarding: toMoney(row.providerExtraOrgOnboarding),
    directOnboarding: toMoney(row.directOnboarding),
  };
}

export function serializePackage(row: {
  id: string;
  name: string;
  slug: string;
  minAssets: number;
  maxAssets: number | null;
  monthlyFee: unknown;
  isCustom: boolean;
  sortOrder: number;
  isActive: boolean;
}): CatalogPackage {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    minAssets: row.minAssets,
    maxAssets: row.maxAssets,
    monthlyFee: toMoney(row.monthlyFee),
    isCustom: row.isCustom,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  };
}

export async function ensurePriceCatalog(client: CatalogClient = db) {
  await client.priceCatalog.upsert({
    where: { id: PRICE_CATALOG_ID },
    update: {},
    create: {
      id: PRICE_CATALOG_SEED.id,
      currency: PRICE_CATALOG_SEED.currency,
      annualDiscountPercent: PRICE_CATALOG_SEED.annualDiscountPercent,
      providerFirstOrgMonthly: PRICE_CATALOG_SEED.providerFirstOrgMonthly,
      providerExtraOrgMonthly: PRICE_CATALOG_SEED.providerExtraOrgMonthly,
      providerFirstOnboarding: PRICE_CATALOG_SEED.providerFirstOnboarding,
      providerExtraOrgOnboarding: PRICE_CATALOG_SEED.providerExtraOrgOnboarding,
      directOnboarding: PRICE_CATALOG_SEED.directOnboarding,
    },
  });

  for (const item of PRICE_PACKAGE_SEED) {
    await client.pricePackage.upsert({
      where: { catalogId_slug: { catalogId: PRICE_CATALOG_ID, slug: item.slug } },
      update: {},
      create: {
        id: item.id,
        catalogId: PRICE_CATALOG_ID,
        name: item.name,
        slug: item.slug,
        minAssets: item.minAssets,
        maxAssets: item.maxAssets,
        monthlyFee: item.monthlyFee,
        isCustom: item.isCustom,
        sortOrder: item.sortOrder,
        isActive: true,
      },
    });
  }
}

export async function ensureDirectHostProvider(client: CatalogClient = db) {
  const existing = await client.serviceProvider.findFirst({
    where: { OR: [{ isDirectHost: true }, { name: DIRECT_HOST_PROVIDER_NAME }, { id: DIRECT_HOST_PROVIDER_ID }] },
  });
  if (existing) {
    if (!existing.isDirectHost || !existing.isActive) {
      return client.serviceProvider.update({
        where: { id: existing.id },
        data: { isDirectHost: true, isActive: true },
      });
    }
    return existing;
  }
  return client.serviceProvider.create({
    data: {
      id: DIRECT_HOST_PROVIDER_ID,
      name: DIRECT_HOST_PROVIDER_NAME,
      primaryContactName: "Vortex Super Admin",
      isActive: true,
      isDirectHost: true,
    },
  });
}

export async function loadPriceCatalog(client: CatalogClient = db) {
  await ensurePriceCatalog(client);
  const catalog = await client.priceCatalog.findUniqueOrThrow({
    where: { id: PRICE_CATALOG_ID },
    include: { packages: { orderBy: { sortOrder: "asc" } } },
  });
  return {
    ...catalog,
    rates: serializeCatalog(catalog),
    packages: catalog.packages.map(serializePackage),
  };
}

export const getPriceCatalog = cache(async () => loadPriceCatalog());

export async function getDirectHostProvider() {
  return ensureDirectHostProvider();
}

export function catalogWriteData(input: CatalogRates) {
  return {
    currency: input.currency.trim().toUpperCase(),
    annualDiscountPercent: moneyString(input.annualDiscountPercent),
    providerFirstOrgMonthly: moneyString(input.providerFirstOrgMonthly),
    providerExtraOrgMonthly: moneyString(input.providerExtraOrgMonthly),
    providerFirstOnboarding: moneyString(input.providerFirstOnboarding),
    providerExtraOrgOnboarding: moneyString(input.providerExtraOrgOnboarding),
    directOnboarding: moneyString(input.directOnboarding),
  };
}
