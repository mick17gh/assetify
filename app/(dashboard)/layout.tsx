import { AppShell } from "@/components/shared/app-shell";
import { RoutePermissionGuard } from "@/components/shared/route-permission-guard";
import { getRequiredSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { APP_ROUTES, SHOW_USAGE_MANUAL } from "@/constants";
import { isOperatorRole, isTenantRole, landingRouteForRole } from "@/lib/roles";
import { loadOperatorShell } from "@/lib/operator-shell";
import { resolveBillingNav } from "@/lib/billing/nav";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  let session;
  try {
    session = await getRequiredSession();
  } catch {
    redirect(APP_ROUTES.SIGN_IN);
  }

  if (isTenantRole(session.role) && !session.organizationId) {
    redirect(APP_ROUTES.SIGN_IN);
  }

  if (isOperatorRole(session.role) && !session.organizationId) {
    redirect(landingRouteForRole(session.role));
  }

  const operator = isOperatorRole(session.role) ? await loadOperatorShell(session) : undefined;
  const billingNav = await resolveBillingNav(session);

  return (
    <AppShell role={session.role} showUsageManual={SHOW_USAGE_MANUAL} operator={operator} billingNav={billingNav}>
      <RoutePermissionGuard role={session.role}>{children}</RoutePermissionGuard>
    </AppShell>
  );
}
