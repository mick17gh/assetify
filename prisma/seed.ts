import { PrismaClient } from "../lib/generated/prisma/client";
import bcrypt from "bcryptjs";
import { evaluateReplacement } from "../lib/replacement";
import {
  ASSET_CONDITION,
  ASSET_REQUEST_STATUS,
  ASSET_REQUEST_URGENCY,
  ASSET_STATUS,
  DEPRECIATION_METHOD,
  DISPOSAL_METHOD,
  MAINTENANCE_STATUS,
  USER_ROLES,
} from "../constants";

const db = new PrismaClient();

async function upsertSeedOrganization(params: {
  name: string;
  serviceProviderId: string;
  maintenanceCostThresholdPercent?: number;
}) {
  const existing = await db.organization.findFirst({
    where: { name: params.name },
  });
  if (existing) {
    return db.organization.update({
      where: { id: existing.id },
      data: {
        serviceProviderId: params.serviceProviderId,
        ...(params.maintenanceCostThresholdPercent != null
          ? { maintenanceCostThresholdPercent: params.maintenanceCostThresholdPercent }
          : {}),
      },
    });
  }
  return db.organization.create({
    data: {
      name: params.name,
      serviceProviderId: params.serviceProviderId,
      maintenanceCostThresholdPercent: params.maintenanceCostThresholdPercent ?? 50,
    },
  });
}

async function main() {
  const providerA = await db.serviceProvider.upsert({
    where: { name: "Asset Management Demo" },
    update: { isActive: true, contactEmail: "platform@assetmgmt.example" },
    create: {
      name: "Asset Management Demo",
      primaryContactName: "Asset Management Platform Admin",
      contactEmail: "platform@assetmgmt.example",
      isActive: true,
    },
  });
  const providerB = await db.serviceProvider.upsert({
    where: { name: "West Africa Asset Services" },
    update: { isActive: true, contactEmail: "platform-b@assetmgmt.example" },
    create: {
      name: "West Africa Asset Services",
      primaryContactName: "West Africa Platform Admin",
      contactEmail: "platform-b@assetmgmt.example",
      isActive: true,
    },
  });

  const organization = await upsertSeedOrganization({
    name: "NY VortAsset Demo Org",
    serviceProviderId: providerA.id,
    maintenanceCostThresholdPercent: 50,
  });

  const region = await db.region.upsert({
    where: { organizationId_name: { organizationId: organization.id, name: "Default" } },
    update: {},
    create: { organizationId: organization.id, name: "Default" },
  });

  const branch = await db.branch.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: "HQ-ACCRA" } },
    update: { regionId: region.id },
    create: {
      organizationId: organization.id,
      regionId: region.id,
      name: "Accra HQ",
      code: "HQ-ACCRA",
      address: "Airport Residential Area",
    },
  });

  const category = await db.category.upsert({
    where: { organizationId_name: { organizationId: organization.id, name: "Laptop" } },
    update: {},
    create: { organizationId: organization.id, name: "Laptop", replacementYears: 3, disposalGraceMonths: 6 },
  });
  const [itDepartment, financeDepartment] = await Promise.all([
    db.department.upsert({
      where: { branchId_name: { branchId: branch.id, name: "IT Department" } },
      update: {},
      create: { branchId: branch.id, name: "IT Department" },
    }),
    db.department.upsert({
      where: { branchId_name: { branchId: branch.id, name: "Finance Department" } },
      update: {},
      create: { branchId: branch.id, name: "Finance Department" },
    }),
  ]);
  const [vendorA, vendorB] = await Promise.all([
    db.vendor.upsert({
      where: { organizationId_name: { organizationId: organization.id, name: "Accra Tech Supplies" } },
      update: {},
      create: {
        organizationId: organization.id,
        name: "Accra Tech Supplies",
        email: "sales@accratechsupplies.com",
        phone: "+233201234567",
      },
    }),
    db.vendor.upsert({
      where: { organizationId_name: { organizationId: organization.id, name: "West Africa Devices Ltd" } },
      update: {},
      create: {
        organizationId: organization.id,
        name: "West Africa Devices Ltd",
        email: "contact@wadevices.com",
        phone: "+233240112233",
      },
    }),
  ]);
  await db.replacementPolicy.upsert({
    where: {
      organizationId_categoryId: {
        organizationId: organization.id,
        categoryId: category.id,
      },
    },
    update: {
      replacementYears: 4,
      disposalGraceMonths: 6,
      isDefault: true,
    },
    create: {
      organizationId: organization.id,
      categoryId: category.id,
      replacementYears: 4,
      disposalGraceMonths: 6,
      isDefault: true,
    },
  });

  await db.depreciationPolicy.upsert({
    where: {
      organizationId_categoryId: {
        organizationId: organization.id,
        categoryId: category.id,
      },
    },
    update: {
      method: DEPRECIATION_METHOD.STRAIGHT_LINE,
      usefulLifeYears: 3,
      salvagePercent: 10,
      isDefault: true,
    },
    create: {
      organizationId: organization.id,
      categoryId: category.id,
      method: DEPRECIATION_METHOD.STRAIGHT_LINE,
      usefulLifeYears: 3,
      salvagePercent: 10,
      isDefault: true,
    },
  });

  const adminEmail = "admin@assetify.com";
  const financeEmail = "finance@assetify.com";
  const staffEmail = "staff@assetify.com";
  const managerEmail = "manager@assetify.com";
  const adminPassword = "pass1234";
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  const adminUser = await db.user.upsert({
    where: { email: adminEmail },
    update: {
      name: "VortAsset Admin",
      role: USER_ROLES.ADMIN,
      isActive: true,
      branchId: branch.id,
      organizationId: organization.id,
      serviceProviderId: null,
      emailVerified: true,
    },
    create: {
      name: "VortAsset Admin",
      email: adminEmail,
      emailVerified: true,
      role: USER_ROLES.ADMIN,
      isActive: true,
      branchId: branch.id,
      organizationId: organization.id,
      serviceProviderId: null,
    },
  });

  const financeUser = await db.user.upsert({
    where: { email: financeEmail },
    update: {
      name: "Finance Manager",
      role: USER_ROLES.FINANCE,
      isActive: true,
      branchId: branch.id,
      organizationId: organization.id,
      serviceProviderId: null,
      emailVerified: true,
    },
    create: {
      name: "Finance Manager",
      email: financeEmail,
      emailVerified: true,
      role: USER_ROLES.FINANCE,
      isActive: true,
      branchId: branch.id,
      organizationId: organization.id,
      serviceProviderId: null,
    },
  });

  const staffUser = await db.user.upsert({
    where: { email: staffEmail },
    update: {
      name: "Demo Staff",
      role: USER_ROLES.STAFF,
      isActive: true,
      branchId: branch.id,
      organizationId: organization.id,
      serviceProviderId: null,
      emailVerified: true,
    },
    create: {
      name: "Demo Staff",
      email: staffEmail,
      emailVerified: true,
      role: USER_ROLES.STAFF,
      isActive: true,
      branchId: branch.id,
      organizationId: organization.id,
      serviceProviderId: null,
    },
  });

  const managerUser = await db.user.upsert({
    where: { email: managerEmail },
    update: {
      name: "Demo Manager",
      role: USER_ROLES.MANAGER,
      isActive: true,
      branchId: branch.id,
      organizationId: organization.id,
      serviceProviderId: null,
      emailVerified: true,
    },
    create: {
      name: "Demo Manager",
      email: managerEmail,
      emailVerified: true,
      role: USER_ROLES.MANAGER,
      isActive: true,
      branchId: branch.id,
      organizationId: organization.id,
      serviceProviderId: null,
    },
  });

  for (const user of [adminUser, financeUser, staffUser, managerUser]) {
    await db.account.upsert({
      where: { id: `seed-account-${user.id}` },
      update: {
        accountId: user.id,
        providerId: "credential",
        userId: user.id,
        password: passwordHash,
      },
      create: {
        id: `seed-account-${user.id}`,
        accountId: user.id,
        providerId: "credential",
        userId: user.id,
        password: passwordHash,
      },
    });
  }

  console.log("[Seed] Users ready (password: pass1234)");
  console.log(`[Seed] Admin: ${adminEmail}`);
  console.log(`[Seed] Finance: ${financeEmail}`);
  console.log(`[Seed] Manager: ${managerEmail}`);
  console.log(`[Seed] Staff: ${staffEmail}`);

  const superAdminEmail = "vortextmgh@gmail.com";
  const platformAdminEmail = "platform@assetmgmt.example";
  const platformAdminBEmail = "platform-b@assetmgmt.example";
  for (const operator of [
    { email: superAdminEmail, name: "Vortex Super Admin", role: USER_ROLES.SUPER_ADMIN, serviceProviderId: null },
    {
      email: platformAdminEmail,
      name: "Asset Management Platform Admin",
      role: USER_ROLES.PLATFORM_ADMIN,
      serviceProviderId: providerA.id,
    },
    {
      email: platformAdminBEmail,
      name: "West Africa Platform Admin",
      role: USER_ROLES.PLATFORM_ADMIN,
      serviceProviderId: providerB.id,
    },
  ]) {
    const user = await db.user.upsert({
      where: { email: operator.email },
      update: {
        name: operator.name,
        role: operator.role,
        isActive: true,
        organizationId: null,
        serviceProviderId: operator.serviceProviderId,
        branchId: null,
        emailVerified: true,
      },
      create: {
        name: operator.name,
        email: operator.email,
        emailVerified: true,
        role: operator.role,
        isActive: true,
        organizationId: null,
        serviceProviderId: operator.serviceProviderId,
      },
    });
    await db.account.upsert({
      where: { id: `seed-account-${user.id}` },
      update: { password: passwordHash, userId: user.id, accountId: user.id, providerId: "credential" },
      create: {
        id: `seed-account-${user.id}`,
        accountId: user.id,
        providerId: "credential",
        userId: user.id,
        password: passwordHash,
      },
    });
  }
  await db.user.deleteMany({ where: { email: "superadmin@vortex.dev" } });
  console.log(`[Seed] Super Admin: ${superAdminEmail}`);
  console.log(`[Seed] Platform Admin A: ${platformAdminEmail}`);
  console.log(`[Seed] Platform Admin B: ${platformAdminBEmail}`);

  const orgA2 = await upsertSeedOrganization({
    name: "Accra Support Org",
    serviceProviderId: providerA.id,
    maintenanceCostThresholdPercent: 50,
  });
  const regionA2 = await db.region.upsert({
    where: { organizationId_name: { organizationId: orgA2.id, name: "Default" } },
    update: {},
    create: { organizationId: orgA2.id, name: "Default" },
  });
  const branchA2 = await db.branch.upsert({
    where: { organizationId_code: { organizationId: orgA2.id, code: "HQ-SUPPORT" } },
    update: { regionId: regionA2.id },
    create: {
      organizationId: orgA2.id,
      regionId: regionA2.id,
      name: "Support HQ",
      code: "HQ-SUPPORT",
    },
  });
  const categoryA2 = await db.category.upsert({
    where: { organizationId_name: { organizationId: orgA2.id, name: "Laptop" } },
    update: {},
    create: { organizationId: orgA2.id, name: "Laptop", replacementYears: 3, disposalGraceMonths: 6 },
  });
  await db.asset.upsert({
    where: { organizationId_ain: { organizationId: orgA2.id, ain: "AIN-SUPPORT-001" } },
    update: {},
    create: {
      ain: "AIN-SUPPORT-001",
      serialNumber: "SN-SUPPORT-1",
      name: "Support Org Laptop",
      status: ASSET_STATUS.ACTIVE,
      condition: ASSET_CONDITION.GOOD,
      purchaseDate: new Date(),
      purchaseCost: 4200,
      branchId: branchA2.id,
      categoryId: categoryA2.id,
      organizationId: orgA2.id,
    },
  });

  const staffEmailA = "staff-a@assetmgmt.example";
  const platformStaff = await db.user.upsert({
    where: { email: staffEmailA },
    update: {
      name: "Asset Management Platform Staff",
      role: USER_ROLES.PLATFORM_STAFF,
      isActive: true,
      organizationId: null,
      serviceProviderId: providerA.id,
      branchId: null,
      emailVerified: true,
    },
    create: {
      name: "Asset Management Platform Staff",
      email: staffEmailA,
      emailVerified: true,
      role: USER_ROLES.PLATFORM_STAFF,
      isActive: true,
      organizationId: null,
      serviceProviderId: providerA.id,
    },
  });
  await db.account.upsert({
    where: { id: `seed-account-${platformStaff.id}` },
    update: { password: passwordHash, userId: platformStaff.id, accountId: platformStaff.id, providerId: "credential" },
    create: {
      id: `seed-account-${platformStaff.id}`,
      accountId: platformStaff.id,
      providerId: "credential",
      userId: platformStaff.id,
      password: passwordHash,
    },
  });
  await db.serviceProviderOrgAssignment.deleteMany({ where: { userId: platformStaff.id } });
  await db.serviceProviderOrgAssignment.create({
    data: { userId: platformStaff.id, organizationId: organization.id },
  });
  console.log(`[Seed] Platform Staff A: ${staffEmailA} (assigned to NY VortAsset Demo Org only)`);

  const orgB = await upsertSeedOrganization({
    name: "Second Demo Org",
    serviceProviderId: providerB.id,
    maintenanceCostThresholdPercent: 50,
  });
  const regionB = await db.region.upsert({
    where: { organizationId_name: { organizationId: orgB.id, name: "Default" } },
    update: {},
    create: { organizationId: orgB.id, name: "Default" },
  });
  const branchB = await db.branch.upsert({
    where: { organizationId_code: { organizationId: orgB.id, code: "HQ-KUMASI" } },
    update: { regionId: regionB.id },
    create: {
      organizationId: orgB.id,
      regionId: regionB.id,
      name: "Kumasi HQ",
      code: "HQ-KUMASI",
    },
  });
  const categoryB = await db.category.upsert({
    where: { organizationId_name: { organizationId: orgB.id, name: "Laptop" } },
    update: {},
    create: { organizationId: orgB.id, name: "Laptop", replacementYears: 3, disposalGraceMonths: 6 },
  });
  const orgBAdmin = await db.user.upsert({
    where: { email: "admin-b@assetify.com" },
    update: {
      role: USER_ROLES.ADMIN,
      organizationId: orgB.id,
      branchId: branchB.id,
      serviceProviderId: null,
      isActive: true,
      emailVerified: true,
    },
    create: {
      name: "Second Org Admin",
      email: "admin-b@assetify.com",
      emailVerified: true,
      role: USER_ROLES.ADMIN,
      organizationId: orgB.id,
      branchId: branchB.id,
      serviceProviderId: null,
      isActive: true,
    },
  });
  await db.account.upsert({
    where: { id: `seed-account-${orgBAdmin.id}` },
    update: { password: passwordHash },
    create: {
      id: `seed-account-${orgBAdmin.id}`,
      accountId: orgBAdmin.id,
      providerId: "credential",
      userId: orgBAdmin.id,
      password: passwordHash,
    },
  });
  await db.asset.upsert({
    where: { organizationId_ain: { organizationId: orgB.id, ain: "AIN-NY-DEMO-001" } },
    update: {},
    create: {
      ain: "AIN-NY-DEMO-001",
      serialNumber: "SN-DEMO-B-1",
      name: "Second Org Laptop",
      status: ASSET_STATUS.ACTIVE,
      condition: ASSET_CONDITION.GOOD,
      purchaseDate: new Date(),
      purchaseCost: 5000,
      branchId: branchB.id,
      categoryId: categoryB.id,
      organizationId: orgB.id,
    },
  });
  console.log("[Seed] Second org admin: admin-b@assetify.com");

  const { ensurePriceCatalog, ensureDirectHostProvider } = await import("../lib/billing/catalog");
  const { backfillBillingAccounts } = await import("../lib/billing/accounts");
  await ensurePriceCatalog(db);
  await ensureDirectHostProvider(db);
  await backfillBillingAccounts(db);
  console.log("[Seed] Billing catalog and accounts ready");

  const assets = await Promise.all(
    Array.from({ length: 5 }).map((_, index) =>
      db.asset.upsert({
        where: { organizationId_ain: { organizationId: organization.id, ain: `AIN-NY-DEMO-00${index + 1}` } },
        update: {},
        create: {
          ain: `AIN-NY-DEMO-00${index + 1}`,
          serialNumber: `SN-DEMO-${index + 1}`,
          name: `Demo Laptop ${index + 1}`,
          status: ASSET_STATUS.ACTIVE,
          condition: ASSET_CONDITION.GOOD,
          purchaseDate: new Date(new Date().getFullYear() - (index + 1), 2, 15),
          purchaseCost: 7500 + index * 600,
          warrantyExpiryDate: new Date(Date.now() + (index + 1) * 30 * 24 * 60 * 60 * 1000),
          branchId: branch.id,
          departmentId: index % 2 === 0 ? itDepartment.id : financeDepartment.id,
          categoryId: category.id,
          vendorId: index % 2 === 0 ? vendorA.id : vendorB.id,
          organizationId: organization.id,
        },
      }),
    ),
  );

  for (const asset of assets) {
    const calc = evaluateReplacement({
      purchaseDate: asset.purchaseDate,
      replacementYears: category.replacementYears,
      disposalGraceMonths: category.disposalGraceMonths,
      estimatedReplacementCost: Number(asset.purchaseCost),
    });

    await db.replacementEvaluation.upsert({
      where: { id: `seed-${asset.id}` },
      update: {
        expectedEndOfLifeDate: calc.expectedEndOfLifeDate,
        recommendedReplaceDate: calc.recommendedReplaceDate,
        disposalEligibleDate: calc.disposalEligibleDate,
        state: calc.state,
        estimatedReplacementCost: calc.estimatedReplacementCost,
      },
      create: {
        id: `seed-${asset.id}`,
        assetId: asset.id,
        expectedEndOfLifeDate: calc.expectedEndOfLifeDate,
        recommendedReplaceDate: calc.recommendedReplaceDate,
        disposalEligibleDate: calc.disposalEligibleDate,
        state: calc.state,
        estimatedReplacementCost: calc.estimatedReplacementCost,
      },
    });

    await db.maintenanceRecord.upsert({
      where: { id: `seed-maint-${asset.id}` },
      update: {},
      create: {
        id: `seed-maint-${asset.id}`,
        assetId: asset.id,
        serviceDate: new Date(),
        description: "Routine service check",
        cost: 250 + Number(asset.purchaseCost) * 0.05,
        vendorName: "Service Partner Ltd",
        status: MAINTENANCE_STATUS.COMPLETED,
      },
    });
  }

  await db.assetRequest.upsert({
    where: { id: "seed-request-1" },
    update: {},
    create: {
      id: "seed-request-1",
      requesterId: staffUser.id,
      organizationId: organization.id,
      branchId: branch.id,
      departmentId: itDepartment.id,
      categoryId: category.id,
      requestedAssetName: "Demo Laptop",
      reason: "Need a laptop for remote project work",
      urgency: ASSET_REQUEST_URGENCY.HIGH,
      notes: "Prefer 16GB RAM model",
      status: ASSET_REQUEST_STATUS.PENDING,
    },
  });

  const disposedAsset = assets[4];
  if (disposedAsset) {
    await db.asset.update({
      where: { id: disposedAsset.id },
      data: { status: ASSET_STATUS.SOLD, isActive: false },
    });
    await db.assetDisposalRecord.upsert({
      where: { assetId: disposedAsset.id },
      update: {},
      create: {
        assetId: disposedAsset.id,
        organizationId: organization.id,
        method: DISPOSAL_METHOD.SOLD,
        disposalDate: new Date(),
        reason: "Sold to employee at end of lease",
        salePrice: 1200,
        buyerName: "Former Employee",
        buyerContact: "employee@example.com",
        bookValueAtDisposal: 1500,
        recommendedSalePrice: 1400,
        disposedByUserId: adminUser.id,
      },
    });
  }
}

main()
  .then(async () => {
    await db.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await db.$disconnect();
    process.exit(1);
  });
