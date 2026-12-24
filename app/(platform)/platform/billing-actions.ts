"use server";

import { revalidatePath } from "next/cache";
import { failValidation, type ActionResult } from "@/lib/action-result";
import { APP_ROUTES, ERROR_MESSAGES, INVOICE_KIND, INVOICE_STATUS, PERMISSION_KEYS, PRICE_CATALOG_ID } from "@/constants";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { assertPermission } from "@/lib/permissions";
import { getRequiredSession } from "@/lib/session";
import { isSuperAdminRole } from "@/lib/roles";
import { catalogWriteData, getPriceCatalog } from "@/lib/billing/catalog";
import { quoteBillingAccount } from "@/lib/billing/load";
import { createInvoice, currentBillingPeriod } from "@/lib/billing/invoices";
import { moneyString, toMoney } from "@/lib/billing/money";
import {
  readSnapshotPackageId,
  readSnapshotPreviousPackageId,
  snapshotCatalog,
  validatePackageBands,
} from "@/lib/billing/quote";
import {
  billingAccountIdSchema,
  extraChargeSchema,
  invoiceIdSchema,
  updateBillingAccountSchema,
  updatePriceCatalogSchema,
  upsertPricePackageSchema,
} from "@/lib/validation/billing";

async function requireSuperAdmin() {
  const session = await getRequiredSession();
  if (!isSuperAdminRole(session.role)) throw new Error(ERROR_MESSAGES.FORBIDDEN);
  assertPermission(session.role, PERMISSION_KEYS.PLATFORM_MANAGE);
  return session;
}

function revalidateBilling() {
  revalidatePath(APP_ROUTES.PLATFORM);
  revalidatePath(APP_ROUTES.PROVIDER_BILLING);
  revalidatePath(APP_ROUTES.SETTINGS_BILLING);
}

function slugify(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

export async function updatePriceCatalogAction(formData: FormData): Promise<void | ActionResult> {
  const session = await requireSuperAdmin();
  const parsed = updatePriceCatalogSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const previous = await getPriceCatalog();
  await db.priceCatalog.update({
    where: { id: PRICE_CATALOG_ID },
    data: catalogWriteData(parsed.data),
  });
  await writeAuditLog({
    actorUserId: session.userId,
    action: "billing.catalog.update",
    entityType: "PriceCatalog",
    entityId: PRICE_CATALOG_ID,
    metadata: { previous: previous.rates, next: parsed.data },
  });
  revalidateBilling();
}

export async function upsertPricePackageAction(formData: FormData): Promise<void | ActionResult> {
  const session = await requireSuperAdmin();
  const parsed = upsertPricePackageSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);
  if (parsed.data.maxAssets != null && parsed.data.maxAssets < parsed.data.minAssets) {
    return { ok: false, formError: "Maximum assets must be greater than or equal to minimum assets." };
  }

  const isCustom = parsed.data.isCustom === "true";
  const isActive = parsed.data.isActive !== "false";
  const existingId = parsed.data.id?.trim();
  const catalog = await getPriceCatalog();
  const nextPackages = catalog.packages
    .filter((item) => item.id !== existingId)
    .concat({
      id: existingId || "new",
      name: parsed.data.name,
      slug: existingId || "new",
      minAssets: parsed.data.minAssets,
      maxAssets: parsed.data.maxAssets,
      monthlyFee: parsed.data.monthlyFee,
      isCustom,
      sortOrder: parsed.data.minAssets,
      isActive,
    });
  const bandError = validatePackageBands(nextPackages);
  if (bandError) return { ok: false, formError: bandError };

  if (existingId) {
    const previous = await db.pricePackage.findUnique({ where: { id: existingId } });
    if (!previous) return { ok: false, formError: "Package was not found." };
    await db.pricePackage.update({
      where: { id: existingId },
      data: {
        name: parsed.data.name,
        minAssets: parsed.data.minAssets,
        maxAssets: parsed.data.maxAssets,
        monthlyFee: moneyString(parsed.data.monthlyFee),
        isCustom,
        isActive,
        sortOrder: parsed.data.minAssets,
      },
    });
    await writeAuditLog({
      actorUserId: session.userId,
      action: "billing.package.update",
      entityType: "PricePackage",
      entityId: existingId,
      metadata: { previous, next: parsed.data },
    });
  } else {
    const slugBase = slugify(parsed.data.name) || "package";
    let slug = slugBase;
    let suffix = 2;
    while (catalog.packages.some((item) => item.slug === slug)) {
      slug = `${slugBase}-${suffix}`;
      suffix += 1;
    }
    const created = await db.pricePackage.create({
      data: {
        catalogId: PRICE_CATALOG_ID,
        name: parsed.data.name,
        slug,
        minAssets: parsed.data.minAssets,
        maxAssets: parsed.data.maxAssets,
        monthlyFee: moneyString(parsed.data.monthlyFee),
        isCustom,
        isActive,
        sortOrder: parsed.data.minAssets,
      },
    });
    await writeAuditLog({
      actorUserId: session.userId,
      action: "billing.package.create",
      entityType: "PricePackage",
      entityId: created.id,
      metadata: { name: created.name },
    });
  }
  revalidateBilling();
}

export async function updateBillingAccountAction(formData: FormData): Promise<void | ActionResult> {
  const session = await requireSuperAdmin();
  const parsed = updateBillingAccountSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const account = await db.billingAccount.findUnique({ where: { id: parsed.data.billingAccountId } });
  if (!account) throw new Error("Billing account was not found.");

  await db.billingAccount.update({
    where: { id: account.id },
    data: {
      cycle: parsed.data.cycle,
      status: parsed.data.status,
      customMonthlyFee: parsed.data.customMonthlyFee == null ? null : moneyString(parsed.data.customMonthlyFee),
      overrideFirstOrgMonthly:
        parsed.data.overrideFirstOrgMonthly == null ? null : moneyString(parsed.data.overrideFirstOrgMonthly),
      overrideExtraOrgMonthly:
        parsed.data.overrideExtraOrgMonthly == null ? null : moneyString(parsed.data.overrideExtraOrgMonthly),
    },
  });
  await writeAuditLog({
    actorUserId: session.userId,
    action: "billing.account.update",
    entityType: "BillingAccount",
    entityId: account.id,
    metadata: parsed.data,
  });
  revalidateBilling();
}

export async function generateSubscriptionInvoiceAction(formData: FormData): Promise<void | ActionResult> {
  const session = await requireSuperAdmin();
  const parsed = billingAccountIdSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const { account, quote } = await quoteBillingAccount(parsed.data.billingAccountId);
  if (account.customerType === "PROVIDER" && quote.usageCount < 1) {
    throw new Error("Add an active organization before generating a subscription invoice.");
  }
  if (quote.customRequired) {
    throw new Error("Set a custom monthly fee before generating this invoice.");
  }
  if (quote.periodAmount == null || quote.lines.length === 0) {
    throw new Error("No matching package covers the current asset count.");
  }
  const catalog = await getPriceCatalog();
  const period = currentBillingPeriod(account.cycle);
  const overlapping = await db.invoice.findFirst({
    where: {
      billingAccountId: account.id,
      kind: INVOICE_KIND.SUBSCRIPTION,
      status: { not: INVOICE_STATUS.VOID },
      periodStart: { lte: period.end },
      periodEnd: { gte: period.start },
    },
    select: { number: true, status: true },
  });
  if (overlapping) {
    throw new Error(`A subscription invoice already exists for this period (${overlapping.number}).`);
  }
  const invoice = await createInvoice({
    billingAccountId: account.id,
    kind: INVOICE_KIND.SUBSCRIPTION,
    currency: quote.currency,
    lines: quote.lines,
    catalog: catalog.rates,
    status: INVOICE_STATUS.DRAFT,
    periodStart: period.start,
    periodEnd: period.end,
    extraSnapshot: {
      usageCount: quote.usageCount,
      packageId: quote.packageId,
      previousPackageId: account.packageId,
      cycle: account.cycle,
    },
  });
  await writeAuditLog({
    actorUserId: session.userId,
    action: "billing.invoice.generate",
    entityType: "Invoice",
    entityId: invoice.id,
    metadata: { number: invoice.number, billingAccountId: account.id, total: toMoney(invoice.total) },
  });
  revalidateBilling();
}

export async function addExtraChargeAction(formData: FormData): Promise<void | ActionResult> {
  const session = await requireSuperAdmin();
  const parsed = extraChargeSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);

  const account = await db.billingAccount.findUnique({ where: { id: parsed.data.billingAccountId } });
  if (!account) throw new Error("Billing account was not found.");
  const catalog = await getPriceCatalog();
  const amount = toMoney(parsed.data.amount);
  const invoice = await createInvoice({
    billingAccountId: account.id,
    kind: INVOICE_KIND.EXTRA,
    currency: catalog.rates.currency,
    lines: [{ description: parsed.data.description, quantity: 1, unitAmount: amount, amount }],
    catalog: catalog.rates,
    status: INVOICE_STATUS.DRAFT,
    notes: parsed.data.notes || null,
  });
  await writeAuditLog({
    actorUserId: session.userId,
    action: "billing.invoice.extra",
    entityType: "Invoice",
    entityId: invoice.id,
    metadata: { number: invoice.number, amount },
  });
  revalidateBilling();
}

export async function issueInvoiceAction(formData: FormData): Promise<void | ActionResult> {
  const session = await requireSuperAdmin();
  const parsed = invoiceIdSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);
  const invoice = await db.invoice.findUnique({
    where: { id: parsed.data.invoiceId },
    include: { lines: true },
  });
  if (!invoice) throw new Error("Invoice was not found.");
  if (invoice.status !== INVOICE_STATUS.DRAFT) throw new Error("Only draft invoices can be issued.");

  const { account, quote } = await quoteBillingAccount(invoice.billingAccountId);
  const catalog = await getPriceCatalog();
  if (invoice.kind === INVOICE_KIND.SUBSCRIPTION) {
    if (account.customerType === "PROVIDER" && quote.usageCount < 1) {
      throw new Error("Add an active organization before issuing this subscription invoice.");
    }
    if (quote.customRequired) {
      throw new Error("Set a custom monthly fee before issuing this invoice.");
    }
    if (quote.periodAmount == null || quote.lines.length === 0) {
      throw new Error("No matching package covers the current asset count.");
    }
  }

  const period = invoice.kind === INVOICE_KIND.SUBSCRIPTION ? currentBillingPeriod(account.cycle) : null;
  const issuedAt = new Date();

  await db.$transaction(async (tx) => {
    if (invoice.kind === INVOICE_KIND.SUBSCRIPTION && period) {
      await tx.invoiceLine.deleteMany({ where: { invoiceId: invoice.id } });
      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          status: INVOICE_STATUS.ISSUED,
          issuedAt,
          currency: quote.currency,
          periodStart: invoice.periodStart ?? period.start,
          periodEnd: invoice.periodEnd ?? period.end,
          total: moneyString(quote.periodAmount ?? 0),
          lines: {
            create: quote.lines.map((line) => ({
              description: line.description,
              quantity: moneyString(line.quantity),
              unitAmount: moneyString(line.unitAmount),
              amount: moneyString(line.amount),
              catalogSnapshot: snapshotCatalog(catalog.rates, {
                usageCount: quote.usageCount,
                packageId: quote.packageId,
                previousPackageId: account.packageId,
                cycle: account.cycle,
              }),
            })),
          },
        },
      });
      await tx.billingAccount.update({
        where: { id: account.id },
        data: {
          packageId: quote.packageId ?? account.packageId,
          currentPeriodStart: invoice.periodStart ?? period.start,
          currentPeriodEnd: invoice.periodEnd ?? period.end,
        },
      });
    } else {
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: INVOICE_STATUS.ISSUED, issuedAt },
      });
    }
  });

  await writeAuditLog({
    actorUserId: session.userId,
    action: "billing.invoice.issue",
    entityType: "Invoice",
    entityId: invoice.id,
    metadata: { number: invoice.number },
  });
  revalidateBilling();
}

export async function markInvoicePaidAction(formData: FormData): Promise<void | ActionResult> {
  const session = await requireSuperAdmin();
  const parsed = invoiceIdSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);
  const invoice = await db.invoice.findUnique({ where: { id: parsed.data.invoiceId } });
  if (!invoice) throw new Error("Invoice was not found.");
  if (invoice.status !== INVOICE_STATUS.ISSUED) throw new Error("Only issued invoices can be marked paid.");

  await db.invoice.update({
    where: { id: invoice.id },
    data: { status: INVOICE_STATUS.PAID, paidAt: new Date() },
  });
  await writeAuditLog({
    actorUserId: session.userId,
    action: "billing.invoice.paid",
    entityType: "Invoice",
    entityId: invoice.id,
    metadata: { number: invoice.number },
  });
  revalidateBilling();
}

export async function voidInvoiceAction(formData: FormData): Promise<void | ActionResult> {
  const session = await requireSuperAdmin();
  const parsed = invoiceIdSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return failValidation(parsed.error);
  const invoice = await db.invoice.findUnique({
    where: { id: parsed.data.invoiceId },
    include: { lines: { select: { catalogSnapshot: true }, take: 1 } },
  });
  if (!invoice) throw new Error("Invoice was not found.");
  if (invoice.status === INVOICE_STATUS.PAID || invoice.status === INVOICE_STATUS.VOID) {
    throw new Error("Paid or void invoices cannot be voided.");
  }

  await db.$transaction(async (tx) => {
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { status: INVOICE_STATUS.VOID },
    });

    if (invoice.kind === INVOICE_KIND.SUBSCRIPTION && invoice.status === INVOICE_STATUS.ISSUED) {
      const snapshot = invoice.lines[0]?.catalogSnapshot;
      const issuedPackageId = readSnapshotPackageId(snapshot);
      const previousPackageId = readSnapshotPreviousPackageId(snapshot);
      const account = await tx.billingAccount.findUnique({
        where: { id: invoice.billingAccountId },
        select: { packageId: true },
      });
      if (account && issuedPackageId && account.packageId === issuedPackageId) {
        const replacement = await tx.invoice.findFirst({
          where: {
            billingAccountId: invoice.billingAccountId,
            kind: INVOICE_KIND.SUBSCRIPTION,
            status: { in: [INVOICE_STATUS.ISSUED, INVOICE_STATUS.PAID] },
            id: { not: invoice.id },
          },
          orderBy: { issuedAt: "desc" },
          include: { lines: { select: { catalogSnapshot: true }, take: 1 } },
        });
        await tx.billingAccount.update({
          where: { id: invoice.billingAccountId },
          data: {
            packageId: readSnapshotPackageId(replacement?.lines[0]?.catalogSnapshot) ?? previousPackageId ?? account.packageId,
          },
        });
      }
    }
  });
  await writeAuditLog({
    actorUserId: session.userId,
    action: "billing.invoice.void",
    entityType: "Invoice",
    entityId: invoice.id,
    metadata: { number: invoice.number },
  });
  revalidateBilling();
}
