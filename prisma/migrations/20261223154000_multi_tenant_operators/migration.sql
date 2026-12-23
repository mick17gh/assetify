-- Operator roles
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'PLATFORM_ADMIN';

ALTER TABLE "session" ADD COLUMN IF NOT EXISTS "activeOrganizationId" TEXT;

-- Per-org catalogs
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;
ALTER TABLE "Vendor" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;
ALTER TABLE "StaffProfile" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;

-- Assign existing catalog rows to the oldest organization, then clone for every other org.
UPDATE "Category" c
SET "organizationId" = o.id
FROM (SELECT id FROM "Organization" ORDER BY "createdAt" ASC LIMIT 1) o
WHERE c."organizationId" IS NULL;

UPDATE "Vendor" v
SET "organizationId" = o.id
FROM (SELECT id FROM "Organization" ORDER BY "createdAt" ASC LIMIT 1) o
WHERE v."organizationId" IS NULL;

-- Clone categories onto other organizations and rewrite asset/request/policy FKs.
DO $$
DECLARE
  default_org TEXT;
  org_row RECORD;
  cat_row RECORD;
  new_id TEXT;
BEGIN
  SELECT id INTO default_org FROM "Organization" ORDER BY "createdAt" ASC LIMIT 1;
  IF default_org IS NULL THEN
    RETURN;
  END IF;

  FOR org_row IN SELECT id FROM "Organization" WHERE id <> default_org LOOP
    FOR cat_row IN SELECT * FROM "Category" WHERE "organizationId" = default_org LOOP
      new_id := 'cat_' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO "Category" (id, "organizationId", name, "replacementYears", "disposalGraceMonths", "createdAt", "updatedAt")
      VALUES (new_id, org_row.id, cat_row.name, cat_row."replacementYears", cat_row."disposalGraceMonths", NOW(), NOW());

      UPDATE "Asset" SET "categoryId" = new_id WHERE "organizationId" = org_row.id AND "categoryId" = cat_row.id;
      UPDATE "AssetRequest" SET "categoryId" = new_id WHERE "organizationId" = org_row.id AND "categoryId" = cat_row.id;

      UPDATE "ReplacementPolicy" SET "categoryId" = new_id WHERE "organizationId" = org_row.id AND "categoryId" = cat_row.id;
      UPDATE "DepreciationPolicy" SET "categoryId" = new_id WHERE "organizationId" = org_row.id AND "categoryId" = cat_row.id;
    END LOOP;
  END LOOP;
END $$;

DO $$
DECLARE
  default_org TEXT;
  org_row RECORD;
  vendor_row RECORD;
  new_id TEXT;
BEGIN
  SELECT id INTO default_org FROM "Organization" ORDER BY "createdAt" ASC LIMIT 1;
  IF default_org IS NULL THEN
    RETURN;
  END IF;

  FOR org_row IN SELECT id FROM "Organization" WHERE id <> default_org LOOP
    FOR vendor_row IN SELECT * FROM "Vendor" WHERE "organizationId" = default_org LOOP
      new_id := 'ven_' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO "Vendor" (id, "organizationId", name, email, phone, "createdAt", "updatedAt")
      VALUES (new_id, org_row.id, vendor_row.name, vendor_row.email, vendor_row.phone, NOW(), NOW());
      UPDATE "Asset" SET "vendorId" = new_id WHERE "organizationId" = org_row.id AND "vendorId" = vendor_row.id;
    END LOOP;
  END LOOP;
END $$;

UPDATE "StaffProfile" sp
SET "organizationId" = u."organizationId"
FROM "user" u
WHERE sp."userId" = u.id AND sp."organizationId" IS NULL AND u."organizationId" IS NOT NULL;

UPDATE "StaffProfile"
SET "organizationId" = (SELECT id FROM "Organization" ORDER BY "createdAt" ASC LIMIT 1)
WHERE "organizationId" IS NULL;

-- If there are no organizations yet, catalog tables may stay empty; otherwise enforce NOT NULL.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Organization") THEN
    ALTER TABLE "Category" ALTER COLUMN "organizationId" SET NOT NULL;
    ALTER TABLE "Vendor" ALTER COLUMN "organizationId" SET NOT NULL;
    ALTER TABLE "StaffProfile" ALTER COLUMN "organizationId" SET NOT NULL;
  END IF;
END $$;

ALTER TABLE "Category" DROP CONSTRAINT IF EXISTS "Category_organizationId_fkey";
ALTER TABLE "Category"
  ADD CONSTRAINT "Category_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Vendor" DROP CONSTRAINT IF EXISTS "Vendor_organizationId_fkey";
ALTER TABLE "Vendor"
  ADD CONSTRAINT "Vendor_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StaffProfile" DROP CONSTRAINT IF EXISTS "StaffProfile_organizationId_fkey";
ALTER TABLE "StaffProfile"
  ADD CONSTRAINT "StaffProfile_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP INDEX IF EXISTS "Category_name_key";
DROP INDEX IF EXISTS "Vendor_name_key";
DROP INDEX IF EXISTS "StaffProfile_employeeCode_key";
DROP INDEX IF EXISTS "Asset_ain_key";
DROP INDEX IF EXISTS "Asset_serialNumber_key";

CREATE UNIQUE INDEX IF NOT EXISTS "Category_organizationId_name_key" ON "Category"("organizationId", "name");
CREATE INDEX IF NOT EXISTS "Category_organizationId_idx" ON "Category"("organizationId");
CREATE UNIQUE INDEX IF NOT EXISTS "Vendor_organizationId_name_key" ON "Vendor"("organizationId", "name");
CREATE INDEX IF NOT EXISTS "Vendor_organizationId_idx" ON "Vendor"("organizationId");
CREATE UNIQUE INDEX IF NOT EXISTS "StaffProfile_organizationId_employeeCode_key" ON "StaffProfile"("organizationId", "employeeCode");
CREATE INDEX IF NOT EXISTS "StaffProfile_organizationId_idx" ON "StaffProfile"("organizationId");
CREATE UNIQUE INDEX IF NOT EXISTS "Asset_organizationId_ain_key" ON "Asset"("organizationId", "ain");
CREATE UNIQUE INDEX IF NOT EXISTS "Asset_organizationId_serialNumber_key" ON "Asset"("organizationId", "serialNumber");
