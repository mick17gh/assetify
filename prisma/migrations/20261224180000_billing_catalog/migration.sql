-- Direct-host provider flag
ALTER TABLE "ServiceProvider" ADD COLUMN "isDirectHost" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "ServiceProvider_isDirectHost_key" ON "ServiceProvider" ("isDirectHost") WHERE "isDirectHost" = true;

CREATE TYPE "BillingCustomerType" AS ENUM ('PROVIDER', 'DIRECT');
CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'ANNUAL');
CREATE TYPE "BillingAccountStatus" AS ENUM ('ACTIVE', 'PAST_DUE', 'SUSPENDED');
CREATE TYPE "InvoiceKind" AS ENUM ('ONBOARDING', 'SUBSCRIPTION', 'EXTRA');
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'VOID');

CREATE TABLE "PriceCatalog" (
    "id" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GHS',
    "annualDiscountPercent" DECIMAL(5,2) NOT NULL,
    "providerFirstOrgMonthly" DECIMAL(12,2) NOT NULL,
    "providerExtraOrgMonthly" DECIMAL(12,2) NOT NULL,
    "providerFirstOnboarding" DECIMAL(12,2) NOT NULL,
    "providerExtraOrgOnboarding" DECIMAL(12,2) NOT NULL,
    "directOnboarding" DECIMAL(12,2) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PriceCatalog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PricePackage" (
    "id" TEXT NOT NULL,
    "catalogId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "minAssets" INTEGER NOT NULL,
    "maxAssets" INTEGER,
    "monthlyFee" DECIMAL(12,2) NOT NULL,
    "isCustom" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "PricePackage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BillingAccount" (
    "id" TEXT NOT NULL,
    "customerType" "BillingCustomerType" NOT NULL,
    "serviceProviderId" TEXT,
    "organizationId" TEXT,
    "cycle" "BillingCycle" NOT NULL DEFAULT 'MONTHLY',
    "status" "BillingAccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "packageId" TEXT,
    "customMonthlyFee" DECIMAL(12,2),
    "overrideFirstOrgMonthly" DECIMAL(12,2),
    "overrideExtraOrgMonthly" DECIMAL(12,2),
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BillingAccount_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "BillingAccount_owner_check" CHECK (
      ("customerType" = 'PROVIDER' AND "serviceProviderId" IS NOT NULL AND "organizationId" IS NULL)
      OR
      ("customerType" = 'DIRECT' AND "organizationId" IS NOT NULL AND "serviceProviderId" IS NULL)
    )
);

CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "billingAccountId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "kind" "InvoiceKind" NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "currency" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "issuedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "notes" TEXT,
    "total" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InvoiceLine" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unitAmount" DECIMAL(12,2) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "catalogSnapshot" JSONB,
    CONSTRAINT "InvoiceLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PricePackage_catalogId_slug_key" ON "PricePackage"("catalogId", "slug");
CREATE INDEX "PricePackage_catalogId_sortOrder_idx" ON "PricePackage"("catalogId", "sortOrder");
CREATE UNIQUE INDEX "BillingAccount_serviceProviderId_key" ON "BillingAccount"("serviceProviderId");
CREATE UNIQUE INDEX "BillingAccount_organizationId_key" ON "BillingAccount"("organizationId");
CREATE INDEX "BillingAccount_customerType_status_idx" ON "BillingAccount"("customerType", "status");
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");
CREATE INDEX "Invoice_billingAccountId_createdAt_idx" ON "Invoice"("billingAccountId", "createdAt");
CREATE INDEX "Invoice_status_createdAt_idx" ON "Invoice"("status", "createdAt");
CREATE INDEX "InvoiceLine_invoiceId_idx" ON "InvoiceLine"("invoiceId");

ALTER TABLE "PricePackage" ADD CONSTRAINT "PricePackage_catalogId_fkey" FOREIGN KEY ("catalogId") REFERENCES "PriceCatalog"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BillingAccount" ADD CONSTRAINT "BillingAccount_serviceProviderId_fkey" FOREIGN KEY ("serviceProviderId") REFERENCES "ServiceProvider"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BillingAccount" ADD CONSTRAINT "BillingAccount_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BillingAccount" ADD CONSTRAINT "BillingAccount_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "PricePackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_billingAccountId_fkey" FOREIGN KEY ("billingAccountId") REFERENCES "BillingAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InvoiceLine" ADD CONSTRAINT "InvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "PriceCatalog" (
  "id", "currency", "annualDiscountPercent",
  "providerFirstOrgMonthly", "providerExtraOrgMonthly",
  "providerFirstOnboarding", "providerExtraOrgOnboarding", "directOnboarding",
  "updatedAt"
) VALUES (
  'global', 'GHS', 10.00,
  300.00, 200.00,
  500.00, 300.00, 500.00,
  CURRENT_TIMESTAMP
);

INSERT INTO "PricePackage" ("id", "catalogId", "name", "slug", "minAssets", "maxAssets", "monthlyFee", "isCustom", "sortOrder", "isActive") VALUES
  ('pkg_essential', 'global', 'Essential', 'essential', 0, 500, 500.00, false, 1, true),
  ('pkg_standard', 'global', 'Standard', 'standard', 501, 1500, 650.00, false, 2, true),
  ('pkg_professional', 'global', 'Professional', 'professional', 1501, 3000, 850.00, false, 3, true),
  ('pkg_business', 'global', 'Business', 'business', 3001, 5000, 1100.00, false, 4, true),
  ('pkg_enterprise', 'global', 'Enterprise', 'enterprise', 5001, NULL, 0.00, true, 5, true);

INSERT INTO "ServiceProvider" ("id", "name", "primaryContactName", "contactEmail", "isActive", "isDirectHost", "createdAt", "updatedAt")
VALUES (
  'sp_vortex_direct',
  'VortexTM Direct',
  'Vortex Super Admin',
  'vortextmgh@gmail.com',
  true,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO UPDATE SET "isDirectHost" = true, "updatedAt" = CURRENT_TIMESTAMP;

INSERT INTO "BillingAccount" ("id", "customerType", "serviceProviderId", "cycle", "status", "createdAt", "updatedAt")
SELECT
  'ba_' || "id",
  'PROVIDER',
  "id",
  'MONTHLY',
  'ACTIVE',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "ServiceProvider"
WHERE "isDirectHost" = false
  AND NOT EXISTS (
    SELECT 1 FROM "BillingAccount" WHERE "BillingAccount"."serviceProviderId" = "ServiceProvider"."id"
  );

INSERT INTO "BillingAccount" ("id", "customerType", "organizationId", "cycle", "status", "createdAt", "updatedAt")
SELECT
  'ba_org_' || "Organization"."id",
  'DIRECT',
  "Organization"."id",
  'MONTHLY',
  'ACTIVE',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "Organization"
INNER JOIN "ServiceProvider" ON "ServiceProvider"."id" = "Organization"."serviceProviderId"
WHERE "ServiceProvider"."isDirectHost" = true
  AND NOT EXISTS (
    SELECT 1 FROM "BillingAccount" WHERE "BillingAccount"."organizationId" = "Organization"."id"
  );
