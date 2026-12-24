import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/billing/money";
import type { BillingQuote } from "@/lib/billing/quote";

export function PlanSummary({
  title,
  quote,
  cycle,
  status,
}: {
  title: string;
  quote: BillingQuote;
  cycle: string;
  status: string;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-4">
      <Card className="border-navy-200 shadow-sm">
        <CardContent className="pt-6">
          <p className="text-xs uppercase tracking-wide text-navy-900/60">Account</p>
          <p className="mt-1 font-semibold text-navy-950">{title}</p>
        </CardContent>
      </Card>
      <Card className="border-navy-200 shadow-sm">
        <CardContent className="pt-6">
          <p className="text-xs uppercase tracking-wide text-navy-900/60">Usage</p>
          <p className="mt-1 font-semibold text-navy-950">
            {quote.usageCount} {quote.customerType === "PROVIDER" ? "organizations" : "assets"}
          </p>
          {quote.packageName ? (
            <p className="text-sm text-navy-900/70">{quote.packageName}</p>
          ) : quote.customerType === "DIRECT" ? (
            <p className="text-sm text-navy-900/70">No matching package</p>
          ) : null}
        </CardContent>
      </Card>
      <Card className="border-navy-200 shadow-sm">
        <CardContent className="pt-6">
          <p className="text-xs uppercase tracking-wide text-navy-900/60">{cycle === "ANNUAL" ? "Annual amount" : "Monthly amount"}</p>
          <p className="mt-1 font-semibold text-navy-950">
            {quote.customerType === "DIRECT" && !quote.packageName
              ? "No matching package"
              : formatMoney(quote.periodAmount, quote.currency)}
          </p>
        </CardContent>
      </Card>
      <Card className="border-navy-200 shadow-sm">
        <CardContent className="pt-6">
          <p className="text-xs uppercase tracking-wide text-navy-900/60">Status</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge className="bg-navy-100 text-navy-800">{status}</Badge>
            <Badge className="bg-zinc-100 text-zinc-700">{cycle}</Badge>
            {quote.upgradeDue ? <Badge className="bg-amber-100 text-amber-800">Upgrade due</Badge> : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
