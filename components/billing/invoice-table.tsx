import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney, toMoney } from "@/lib/billing/money";

const STATUS_CLASS: Record<string, string> = {
  DRAFT: "bg-amber-100 text-amber-800",
  ISSUED: "bg-sky-100 text-sky-800",
  PAID: "bg-emerald-100 text-emerald-700",
  VOID: "bg-zinc-100 text-zinc-600",
};

export function InvoiceTable({
  invoices,
  currency,
  emptyLabel = "No invoices yet.",
  showCustomer = false,
  actions,
}: {
  invoices: Array<{
    id: string;
    number: string;
    kind: string;
    status: string;
    total: unknown;
    currency?: string | null;
    customerName?: string | null;
    createdAt: Date;
    issuedAt: Date | null;
    lines: Array<{ description: string }>;
  }>;
  currency: string;
  emptyLabel?: string;
  showCustomer?: boolean;
  actions?: (invoice: { id: string; number: string; status: string }) => ReactNode;
}) {
  const columnCount = 5 + (showCustomer ? 1 : 0) + (actions ? 1 : 0);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Invoice</TableHead>
          {showCustomer ? <TableHead>Customer</TableHead> : null}
          <TableHead>Kind</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Amount</TableHead>
          <TableHead>Issued</TableHead>
          {actions ? <TableHead className="text-right">Actions</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {invoices.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columnCount} className="py-8 text-center text-navy-900/60">
              {emptyLabel}
            </TableCell>
          </TableRow>
        ) : (
          invoices.map((invoice) => (
            <TableRow key={invoice.id}>
              <TableCell>
                <div className="font-medium text-navy-950">{invoice.number}</div>
                <div className="space-y-0.5 text-xs text-navy-900/60">
                  {(invoice.lines.length ? invoice.lines : [{ description: "Invoice" }]).map((line, index) => (
                    <div key={`${invoice.id}-${index}`}>{line.description}</div>
                  ))}
                </div>
              </TableCell>
              {showCustomer ? <TableCell>{invoice.customerName ?? "—"}</TableCell> : null}
              <TableCell>{invoice.kind}</TableCell>
              <TableCell>
                <Badge className={STATUS_CLASS[invoice.status] ?? "bg-zinc-100 text-zinc-600"}>{invoice.status}</Badge>
              </TableCell>
              <TableCell>{formatMoney(toMoney(invoice.total), invoice.currency || currency)}</TableCell>
              <TableCell>{invoice.issuedAt ? invoice.issuedAt.toLocaleDateString() : invoice.createdAt.toLocaleDateString()}</TableCell>
              {actions ? <TableCell className="text-right">{actions(invoice)}</TableCell> : null}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}
