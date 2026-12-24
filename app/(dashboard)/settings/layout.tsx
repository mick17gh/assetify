import { SettingsNav } from "@/components/settings/settings-nav";
import { hasPermission } from "@/lib/permissions";
import { getRequiredSession } from "@/lib/session";
import { PERMISSION_KEYS } from "@/constants";
import { organizationHasDirectBilling } from "@/lib/billing/load";
import { redirect } from "next/navigation";
import { APP_ROUTES } from "@/constants";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await getRequiredSession();
  const canManage = hasPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const canBill = hasPermission(session.role, PERMISSION_KEYS.BILLING_READ);
  const showBilling = Boolean(session.organizationId && canBill && (await organizationHasDirectBilling(session.organizationId)));

  if (!canManage && !(canBill && showBilling)) {
    redirect(APP_ROUTES.DASHBOARD);
  }

  return (
    <div>
      <SettingsNav showBilling={showBilling} billingOnly={!canManage} />
      {children}
    </div>
  );
}
