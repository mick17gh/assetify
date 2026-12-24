export const PRICE_CATALOG_SEED = {
  id: "global",
  currency: "GHS",
  annualDiscountPercent: "10.00",
  providerFirstOrgMonthly: "300.00",
  providerExtraOrgMonthly: "200.00",
  providerFirstOnboarding: "500.00",
  providerExtraOrgOnboarding: "300.00",
  directOnboarding: "500.00",
} as const;

export const PRICE_PACKAGE_SEED = [
  { id: "pkg_essential", name: "Essential", slug: "essential", minAssets: 0, maxAssets: 500, monthlyFee: "500.00", isCustom: false, sortOrder: 1 },
  { id: "pkg_standard", name: "Standard", slug: "standard", minAssets: 501, maxAssets: 1500, monthlyFee: "650.00", isCustom: false, sortOrder: 2 },
  { id: "pkg_professional", name: "Professional", slug: "professional", minAssets: 1501, maxAssets: 3000, monthlyFee: "850.00", isCustom: false, sortOrder: 3 },
  { id: "pkg_business", name: "Business", slug: "business", minAssets: 3001, maxAssets: 5000, monthlyFee: "1100.00", isCustom: false, sortOrder: 4 },
  { id: "pkg_enterprise", name: "Enterprise", slug: "enterprise", minAssets: 5001, maxAssets: null, monthlyFee: "0.00", isCustom: true, sortOrder: 5 },
] as const;
