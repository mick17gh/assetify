import { redirect } from "next/navigation";
import { APP_ROUTES, PERMISSION_KEYS } from "@/constants";
import { organizationHasDirectBilling } from "@/lib/billing/load";
import { hasPermission } from "@/lib/permissions";
import { getRequiredSession } from "@/lib/session";

export default async function SettingsIndexPage() {
  const session = await getRequiredSession();
  if (!hasPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE)) {
    if (
      hasPermission(session.role, PERMISSION_KEYS.BILLING_READ) &&
      (await organizationHasDirectBilling(session.organizationId))
    ) {
      redirect(APP_ROUTES.SETTINGS_BILLING);
    }
    redirect(APP_ROUTES.DASHBOARD);
  }
  redirect(APP_ROUTES.SETTINGS_ORGANIZATION);
}
