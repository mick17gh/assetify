import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { ORGANIZATION_INDUSTRY, ORGANIZATION_TYPE, USER_ROLES } from "@/constants";
import { db } from "@/lib/db";
import { STARTER_CATEGORIES } from "@/lib/org-catalog";
import { getPlatformSettings } from "@/lib/platform-settings";
import { assertUserRoleScope } from "@/lib/role-invariants";
import { billDirectOnboarding, billProviderOnboarding } from "@/lib/billing/onboarding";
import type { enrollOrganizationSchema } from "@/lib/validation/organization-enroll";
import type { z } from "zod";
import { Prisma } from "@/lib/generated/prisma/client";

type EnrollOrganizationInput = z.infer<typeof enrollOrganizationSchema>;

export async function createOrganizationWithAdmin(params: {
  serviceProviderId: string;
  input: EnrollOrganizationInput;
  billing: "PROVIDER" | "DIRECT";
}) {
  const type = params.input.organizationType;
  const industry = params.input.industry;
  const passwordHash = await bcrypt.hash(params.input.adminPassword, 10);
  const platformSettings = (await getPlatformSettings()) as Prisma.InputJsonValue;

  return db.$transaction(async (tx) => {
    const created = await tx.organization.create({
      data: {
        name: params.input.name,
        serviceProviderId: params.serviceProviderId,
        organizationType: type && Object.values(ORGANIZATION_TYPE).includes(type as never) ? (type as never) : null,
        industry: industry && Object.values(ORGANIZATION_INDUSTRY).includes(industry as never) ? industry : null,
        primaryContactName: params.input.primaryContactName || null,
        contactEmail: params.input.contactEmail || null,
        contactPhone: params.input.contactPhone || null,
        address: params.input.address || null,
        settings: platformSettings,
      },
    });

    const region = await tx.region.create({
      data: { name: "Default", organizationId: created.id },
    });
    const branch = await tx.branch.create({
      data: {
        organizationId: created.id,
        regionId: region.id,
        name: params.input.branchName,
        code: params.input.branchCode.toUpperCase(),
      },
    });

    await tx.category.createMany({
      data: STARTER_CATEGORIES.map((category) => ({
        organizationId: created.id,
        name: category.name,
        replacementYears: category.replacementYears,
        disposalGraceMonths: category.disposalGraceMonths,
      })),
    });

    assertUserRoleScope({
      role: USER_ROLES.ADMIN,
      organizationId: created.id,
      serviceProviderId: null,
    });
    const admin = await tx.user.create({
      data: {
        name: params.input.adminName,
        email: params.input.adminEmail,
        emailVerified: true,
        role: USER_ROLES.ADMIN,
        isActive: true,
        branchId: branch.id,
        organizationId: created.id,
        serviceProviderId: null,
      },
    });
    await tx.account.create({
      data: {
        id: randomUUID(),
        accountId: admin.id,
        providerId: "credential",
        userId: admin.id,
        password: passwordHash,
      },
    });

    if (params.billing === "DIRECT") {
      await billDirectOnboarding({
        organizationId: created.id,
        organizationName: created.name,
        client: tx,
      });
    } else {
      await billProviderOnboarding({
        serviceProviderId: params.serviceProviderId,
        organizationName: created.name,
        client: tx,
      });
    }

    return created;
  }, { timeout: 20000 });
}
