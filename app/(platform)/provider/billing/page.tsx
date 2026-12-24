import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoading } from "@/components/shared/page-loading";
import { Card, CardContent } from "@/components/ui/card";
import { InvoiceTable } from "@/components/billing/invoice-table";
import { PlanSummary } from "@/components/billing/plan-summary";
import { APP_ROUTES, PERMISSION_KEYS } from "@/constants";
import { getProviderBillingView } from "@/lib/billing/load";
import { hasPermission } from "@/lib/permissions";
import { isPlatformAdminRole, isSuperAdminRole } from "@/lib/roles";
import { getRequiredSession } from "@/lib/session";

async function ProviderBillingContent() {
  const session = await getRequiredSession();
  if (!hasPermission(session.role, PERMISSION_KEYS.BILLING_READ)) redirect(APP_ROUTES.DASHBOARD);
  if (!isPlatformAdminRole(session.role) && !isSuperAdminRole(session.role)) {
    redirect(APP_ROUTES.ORGANIZATIONS);
  }
  if (!session.serviceProviderId && !isSuperAdminRole(session.role)) {
    redirect(APP_ROUTES.ORGANIZATIONS);
  }
  if (isSuperAdminRole(session.role)) redirect(`${APP_ROUTES.PLATFORM}?tab=billing`);
  if (!session.serviceProviderId) redirect(APP_ROUTES.ORGANIZATIONS);

  const view = await getProviderBillingView(session.serviceProviderId);
  if (!view) {
    return (
      <div className="space-y-5">
        <PageHeader title="Billing" description="Your provider subscription and invoices." />
        <Card className="border-navy-200 shadow-sm">
          <CardContent className="pt-6 text-sm text-navy-900/70">No billing account is set up for this provider yet.</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing"
        description="Read-only view of your provider subscription, usage, and invoices. Super Admin manages prices and payments."
      />
      <PlanSummary
        title={view.account.serviceProvider?.name ?? "Service provider"}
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

export default function ProviderBillingPage() {
  return (
    <Suspense fallback={<PageLoading rows={6} />}>
      <ProviderBillingContent />
    </Suspense>
  );
}
