import { INVOICE_KIND, INVOICE_STATUS } from "@/constants";
import { db } from "@/lib/db";
import { moneyString } from "@/lib/billing/money";
import type { CatalogRates, QuoteLine } from "@/lib/billing/quote";
import { snapshotCatalog } from "@/lib/billing/quote";
import { Prisma } from "@/lib/generated/prisma/client";

type CatalogClient = Prisma.TransactionClient | typeof db;

async function nextInvoiceNumber(client: CatalogClient) {
  const year = new Date().getFullYear();
  const prefix = `VA-${year}-`;
  const latest = await client.invoice.findFirst({
    where: { number: { startsWith: prefix } },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const next = latest ? Number(latest.number.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(Number.isFinite(next) ? next : 1).padStart(4, "0")}`;
}

export async function createInvoice(params: {
  billingAccountId: string;
  kind: (typeof INVOICE_KIND)[keyof typeof INVOICE_KIND];
  currency: string;
  lines: QuoteLine[];
  catalog: CatalogRates;
  status?: (typeof INVOICE_STATUS)[keyof typeof INVOICE_STATUS];
  periodStart?: Date | null;
  periodEnd?: Date | null;
  notes?: string | null;
  extraSnapshot?: Record<string, unknown>;
  client?: CatalogClient;
}) {
  const client = params.client ?? db;
  const total = params.lines.reduce((sum, line) => sum + line.amount, 0);
  const status = params.status ?? INVOICE_STATUS.DRAFT;
  const now = new Date();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await client.invoice.create({
        data: {
          billingAccountId: params.billingAccountId,
          number: await nextInvoiceNumber(client),
          kind: params.kind,
          status,
          currency: params.currency,
          periodStart: params.periodStart ?? null,
          periodEnd: params.periodEnd ?? null,
          issuedAt: status === INVOICE_STATUS.ISSUED || status === INVOICE_STATUS.PAID ? now : null,
          notes: params.notes ?? null,
          total: moneyString(total),
          lines: {
            create: params.lines.map((line) => ({
              description: line.description,
              quantity: moneyString(line.quantity),
              unitAmount: moneyString(line.unitAmount),
              amount: moneyString(line.amount),
              catalogSnapshot: snapshotCatalog(params.catalog, params.extraSnapshot),
            })),
          },
        },
        include: { lines: true },
      });
    } catch (error) {
      const retryable = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
      if (!retryable || attempt === 4) throw error;
    }
  }

  throw new Error("Could not allocate an invoice number.");
}

export function currentBillingPeriod(cycle: "MONTHLY" | "ANNUAL", now = new Date()) {
  if (cycle === "ANNUAL") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    end.setDate(end.getDate() - 1);
    return { start, end };
  }
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { start, end };
}
