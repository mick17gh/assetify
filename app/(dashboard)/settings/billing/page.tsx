import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoading } from "@/components/shared/page-loading";
import { Card, CardContent } from "@/components/ui/card";
import { InvoiceTable } from "@/components/billing/invoice-table";
import { PlanSummary } from "@/components/billing/plan-summary";
import { APP_ROUTES, PERMISSION_KEYS } from "@/constants";
import { getDirectOrgBillingView } from "@/lib/billing/load";
import { hasPermission } from "@/lib/permissions";
import { getRequiredSession } from "@/lib/session";

async function BillingSettingsContent() {
  const session = await getRequiredSession();
  if (!hasPermission(session.role, PERMISSION_KEYS.BILLING_READ) || !session.organizationId) {
    redirect(APP_ROUTES.DASHBOARD);
  }

  const view = await getDirectOrgBillingView(session.organizationId);
  if (!view) redirect(APP_ROUTES.DASHBOARD);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing"
        description="Read-only view of this organization's package, asset usage, and invoices."
      />
      <PlanSummary
        title={view.account.organization?.name ?? "Organization"}
        quote={view.quote}
        cycle={view.account.cycle}
        status={view.account.status}
      />
      <Card className="border-navy-200 shadow-sm">
        <CardContent className="pt-6">
          <InvoiceTable invoices={view.invoices} currency={view.quote.currency} />
        </CardContent>
      </Card>
    </div>
  );
}

export default function BillingSettingsPage() {
  return (
    <Suspense fallback={<PageLoading rows={4} />}>
      <BillingSettingsContent />
    </Suspense>
  );
}
