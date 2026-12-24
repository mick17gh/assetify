import { USER_ROLES } from "@/constants";
import { organizationHasDirectBilling } from "@/lib/billing/load";
import { isPlatformAdminRole, isSuperAdminRole } from "@/lib/roles";
import type { AppSession } from "@/lib/session";

export async function resolveBillingNav(session: AppSession): Promise<"provider" | "tenant" | null> {
  if (isPlatformAdminRole(session.role) && session.serviceProviderId) return "provider";
  if (!session.organizationId) return null;
  if (session.role === USER_ROLES.ADMIN || session.role === USER_ROLES.FINANCE || isSuperAdminRole(session.role)) {
    return (await organizationHasDirectBilling(session.organizationId)) ? "tenant" : null;
  }
  return null;
}
