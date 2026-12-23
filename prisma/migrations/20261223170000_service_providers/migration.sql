-- Service Provider companies
CREATE TABLE "ServiceProvider" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "primaryContactName" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceProvider_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ServiceProvider_name_key" ON "ServiceProvider"("name");

INSERT INTO "ServiceProvider" ("id", "name", "primaryContactName", "contactEmail", "isActive", "createdAt", "updatedAt")
VALUES (
  'sp_asset_mgmt_demo',
  'Asset Management Demo',
  'Asset Management Platform Admin',
  'platform@assetmgmt.example',
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);

ALTER TABLE "Organization" ADD COLUMN "serviceProviderId" TEXT;

UPDATE "Organization"
SET "serviceProviderId" = 'sp_asset_mgmt_demo'
WHERE "serviceProviderId" IS NULL;

ALTER TABLE "Organization" ALTER COLUMN "serviceProviderId" SET NOT NULL;

ALTER TABLE "user" ADD COLUMN "serviceProviderId" TEXT;

UPDATE "user"
SET "serviceProviderId" = 'sp_asset_mgmt_demo'
WHERE "role" = 'PLATFORM_ADMIN' AND "serviceProviderId" IS NULL;

DROP INDEX IF EXISTS "Organization_name_key";

CREATE UNIQUE INDEX "Organization_serviceProviderId_name_key" ON "Organization"("serviceProviderId", "name");
CREATE INDEX "Organization_serviceProviderId_idx" ON "Organization"("serviceProviderId");
CREATE INDEX "user_serviceProviderId_idx" ON "user"("serviceProviderId");

ALTER TABLE "Organization"
  ADD CONSTRAINT "Organization_serviceProviderId_fkey"
  FOREIGN KEY ("serviceProviderId") REFERENCES "ServiceProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "user"
  ADD CONSTRAINT "user_serviceProviderId_fkey"
  FOREIGN KEY ("serviceProviderId") REFERENCES "ServiceProvider"("id") ON DELETE SET NULL ON UPDATE CASCADE;
