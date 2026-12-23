-- Platform Staff org assignments
CREATE TABLE "ServiceProviderOrgAssignment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServiceProviderOrgAssignment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ServiceProviderOrgAssignment_userId_organizationId_key" ON "ServiceProviderOrgAssignment"("userId", "organizationId");
CREATE INDEX "ServiceProviderOrgAssignment_organizationId_idx" ON "ServiceProviderOrgAssignment"("organizationId");

ALTER TABLE "ServiceProviderOrgAssignment"
  ADD CONSTRAINT "ServiceProviderOrgAssignment_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ServiceProviderOrgAssignment"
  ADD CONSTRAINT "ServiceProviderOrgAssignment_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Repair unbound operator/tenant rows before enforcing role scope.
UPDATE "user"
SET "organizationId" = NULL, "serviceProviderId" = NULL
WHERE "role" = 'SUPER_ADMIN';

UPDATE "user"
SET "serviceProviderId" = NULL
WHERE "role" IN ('ADMIN', 'MANAGER', 'STAFF', 'FINANCE');

ALTER TABLE "user" DROP CONSTRAINT IF EXISTS "user_role_scope_check";
ALTER TABLE "user" ADD CONSTRAINT "user_role_scope_check" CHECK (
  ("role" = 'SUPER_ADMIN' AND "organizationId" IS NULL AND "serviceProviderId" IS NULL)
  OR ("role" IN ('PLATFORM_ADMIN', 'PLATFORM_STAFF') AND "organizationId" IS NULL AND "serviceProviderId" IS NOT NULL)
  OR ("role" IN ('ADMIN', 'MANAGER', 'STAFF', 'FINANCE') AND "organizationId" IS NOT NULL AND "serviceProviderId" IS NULL)
);
