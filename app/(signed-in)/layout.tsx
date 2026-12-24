import { redirect } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { APP_ROUTES, SHOW_USAGE_MANUAL } from "@/constants";
import { isOperatorRole, isTenantRole } from "@/lib/roles";
import { loadOperatorShell } from "@/lib/operator-shell";
import { resolveBillingNav } from "@/lib/billing/nav";
import { getRequiredSession } from "@/lib/session";

export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
  let session;
  try {
    session = await getRequiredSession();
  } catch {
    redirect(APP_ROUTES.SIGN_IN);
  }

  if (isTenantRole(session.role) && !session.organizationId) {
    redirect(APP_ROUTES.SIGN_IN);
  }

  const operator = isOperatorRole(session.role) ? await loadOperatorShell(session) : undefined;
  const billingNav = await resolveBillingNav(session);

  return (
    <AppShell role={session.role} showUsageManual={SHOW_USAGE_MANUAL} operator={operator} billingNav={billingNav}>
      {children}
    </AppShell>
  );
}
