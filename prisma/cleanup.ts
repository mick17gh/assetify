import { PrismaClient } from "../lib/generated/prisma/client";
import bcrypt from "bcryptjs";
import { USER_ROLES } from "../constants";

const db = new PrismaClient();
const SUPER_ADMIN_EMAIL = "vortextmgh@gmail.com";
const SUPER_ADMIN_PASSWORD = "pass1234";

async function main() {
  const args = new Set(process.argv.slice(2));
  if (!args.has("--yes")) {
    throw new Error("Refusing to clean the database. Re-run with --yes.");
  }
  if (process.env.NODE_ENV === "production" && !args.has("--yes")) {
    throw new Error("Refusing to clean a production database without --yes.");
  }

  const tables = await db.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT IN ('_prisma_migrations', 'PlatformSetting')
  `;

  if (tables.length) {
    const quoted = tables.map((row) => `"${row.tablename}"`).join(", ");
    await db.$executeRawUnsafe(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
  }

  const passwordHash = await bcrypt.hash(SUPER_ADMIN_PASSWORD, 10);
  const user = await db.user.create({
    data: {
      name: "Vortex Super Admin",
      email: SUPER_ADMIN_EMAIL,
      emailVerified: true,
      role: USER_ROLES.SUPER_ADMIN,
      isActive: true,
      organizationId: null,
      serviceProviderId: null,
    },
  });
  await db.account.create({
    data: {
      id: `cleanup-account-${user.id}`,
      accountId: user.id,
      providerId: "credential",
      userId: user.id,
      password: passwordHash,
    },
  });

  const { ensurePriceCatalog, ensureDirectHostProvider } = await import("../lib/billing/catalog");
  await ensurePriceCatalog(db);
  await ensureDirectHostProvider(db);

  console.log(`[Cleanup] Kept migrations and PlatformSetting. Super Admin: ${SUPER_ADMIN_EMAIL}`);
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
