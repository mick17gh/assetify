import { redirect } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { APP_ROUTES, SHOW_USAGE_MANUAL } from "@/constants";
import { isOperatorRole } from "@/lib/roles";
import { loadOperatorShell } from "@/lib/operator-shell";
import { resolveBillingNav } from "@/lib/billing/nav";
import { getRequiredSession } from "@/lib/session";

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  let session;
  try {
    session = await getRequiredSession();
  } catch {
    redirect(APP_ROUTES.SIGN_IN);
  }

  if (!isOperatorRole(session.role)) {
    redirect(APP_ROUTES.DASHBOARD);
  }

  return (
    <AppShell
      role={session.role}
      showUsageManual={SHOW_USAGE_MANUAL}
      operator={await loadOperatorShell(session)}
      billingNav={await resolveBillingNav(session)}
    >
      {children}
    </AppShell>
  );
}
