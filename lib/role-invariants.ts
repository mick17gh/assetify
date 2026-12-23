import { USER_ROLES } from "@/constants";
import { isProviderBoundRole, isSuperAdminRole, isTenantRole } from "@/lib/roles";

export function assertUserRoleScope(params: {
  role: string;
  organizationId: string | null | undefined;
  serviceProviderId: string | null | undefined;
}) {
  const organizationId = params.organizationId ?? null;
  const serviceProviderId = params.serviceProviderId ?? null;

  if (isSuperAdminRole(params.role)) {
    if (organizationId || serviceProviderId) {
      throw new Error("Super Admin accounts stay unbound to an organization or service provider.");
    }
    return;
  }

  if (isProviderBoundRole(params.role)) {
    if (!serviceProviderId || organizationId) {
      throw new Error("Platform operators must belong to a service provider and cannot have a home organization.");
    }
    return;
  }

  if (isTenantRole(params.role)) {
    if (!organizationId || serviceProviderId) {
      throw new Error("Tenant users must belong to an organization and cannot be bound to a service provider.");
    }
    return;
  }

  throw new Error(`Unsupported role: ${params.role || USER_ROLES.STAFF}`);
}
