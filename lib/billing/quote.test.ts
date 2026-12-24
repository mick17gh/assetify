import { describe, expect, it } from "vitest";
import { BILLING_CYCLE } from "@/constants";
import { applyAnnualAmount } from "@/lib/billing/money";
import {
  matchPackage,
  quoteDirectSubscription,
  quoteOnboarding,
  quoteProviderSubscription,
  snapshotCatalog,
  validatePackageBands,
  type CatalogPackage,
  type CatalogRates,
} from "@/lib/billing/quote";

const catalog: CatalogRates = {
  currency: "GHS",
  annualDiscountPercent: 10,
  providerFirstOrgMonthly: 300,
  providerExtraOrgMonthly: 200,
  providerFirstOnboarding: 500,
  providerExtraOrgOnboarding: 300,
  directOnboarding: 500,
};

const packages: CatalogPackage[] = [
  { id: "pkg_essential", name: "Essential", slug: "essential", minAssets: 0, maxAssets: 500, monthlyFee: 500, isCustom: false, sortOrder: 1, isActive: true },
  { id: "pkg_standard", name: "Standard", slug: "standard", minAssets: 501, maxAssets: 1500, monthlyFee: 650, isCustom: false, sortOrder: 2, isActive: true },
  { id: "pkg_professional", name: "Professional", slug: "professional", minAssets: 1501, maxAssets: 3000, monthlyFee: 850, isCustom: false, sortOrder: 3, isActive: true },
  { id: "pkg_business", name: "Business", slug: "business", minAssets: 3001, maxAssets: 5000, monthlyFee: 1100, isCustom: false, sortOrder: 4, isActive: true },
  { id: "pkg_enterprise", name: "Enterprise", slug: "enterprise", minAssets: 5001, maxAssets: null, monthlyFee: 0, isCustom: true, sortOrder: 5, isActive: true },
];

describe("quoteProviderSubscription", () => {
  it("charges the first-org fee for one organization", () => {
    const quote = quoteProviderSubscription({ catalog, cycle: BILLING_CYCLE.MONTHLY, activeOrgCount: 1 });
    expect(quote.monthlyAmount).toBe(300);
    expect(quote.periodAmount).toBe(300);
  });

  it("adds the extra-org fee for each additional organization", () => {
    const quote = quoteProviderSubscription({ catalog, cycle: BILLING_CYCLE.MONTHLY, activeOrgCount: 3 });
    expect(quote.monthlyAmount).toBe(700);
    expect(quote.lines.map((line) => line.description)).toEqual(["First organization", "Additional organizations"]);
  });

  it("quotes zero when a provider has no active organizations", () => {
    const quote = quoteProviderSubscription({ catalog, cycle: BILLING_CYCLE.MONTHLY, activeOrgCount: 0 });
    expect(quote.monthlyAmount).toBe(0);
    expect(quote.lines).toEqual([]);
  });

  it("uses account overrides instead of catalog fees", () => {
    const quote = quoteProviderSubscription({
      catalog,
      cycle: BILLING_CYCLE.MONTHLY,
      activeOrgCount: 2,
      overrideFirstOrgMonthly: 250,
      overrideExtraOrgMonthly: 150,
    });
    expect(quote.monthlyAmount).toBe(400);
  });

  it("applies the catalog annual discount", () => {
    const quote = quoteProviderSubscription({ catalog, cycle: BILLING_CYCLE.ANNUAL, activeOrgCount: 2 });
    expect(quote.monthlyAmount).toBe(500);
    expect(quote.periodAmount).toBe(5400);
    expect(applyAnnualAmount(500, 10)).toBe(5400);
  });
});

describe("quoteDirectSubscription", () => {
  it("maps asset counts onto package bands", () => {
    expect(matchPackage(packages, 500)?.slug).toBe("essential");
    expect(matchPackage(packages, 501)?.slug).toBe("standard");
    expect(matchPackage(packages, 1501)?.slug).toBe("professional");
    expect(matchPackage(packages, 3001)?.slug).toBe("business");
    expect(matchPackage(packages, 5001)?.slug).toBe("enterprise");
  });

  it("flags an upgrade when the live package differs from the billed package", () => {
    const quote = quoteDirectSubscription({
      catalog,
      cycle: BILLING_CYCLE.MONTHLY,
      assetCount: 800,
      packages,
      billedPackageId: "pkg_essential",
    });
    expect(quote.packageName).toBe("Standard");
    expect(quote.upgradeDue).toBe(true);
    expect(quote.monthlyAmount).toBe(650);
  });

  it("requires a custom fee for Enterprise", () => {
    const quote = quoteDirectSubscription({
      catalog,
      cycle: BILLING_CYCLE.MONTHLY,
      assetCount: 6000,
      packages,
    });
    expect(quote.customRequired).toBe(true);
    expect(quote.monthlyAmount).toBeNull();
  });
});

describe("invoice snapshot isolation", () => {
  it("keeps quoted amounts after catalog rates change", () => {
    const issued = quoteOnboarding({ catalog, kind: "DIRECT", organizationName: "Acme" });
    const snapshot = snapshotCatalog(catalog, { amount: issued.amount, packageId: "pkg_essential" });
    const laterCatalog = { ...catalog, directOnboarding: 750 };
    const laterQuote = quoteOnboarding({ catalog: laterCatalog, kind: "DIRECT" });
    expect(issued.amount).toBe(500);
    expect(snapshot.directOnboarding).toBe(500);
    expect(snapshot).toMatchObject({ packageId: "pkg_essential" });
    expect(laterQuote.amount).toBe(750);
  });
});

describe("validatePackageBands", () => {
  it("accepts the seeded contiguous bands", () => {
    expect(validatePackageBands(packages)).toBeNull();
  });

  it("rejects overlapping or gapped active bands", () => {
    expect(
      validatePackageBands([
        { name: "Essential", minAssets: 0, maxAssets: 500, isActive: true },
        { name: "Standard", minAssets: 500, maxAssets: null, isActive: true },
      ]),
    ).toMatch(/overlaps/);
    expect(
      validatePackageBands([
        { name: "Essential", minAssets: 0, maxAssets: 500, isActive: true },
        { name: "Standard", minAssets: 600, maxAssets: null, isActive: true },
      ]),
    ).toMatch(/Gap/);
  });
});
