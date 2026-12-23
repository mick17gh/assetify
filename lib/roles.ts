import { USER_ROLES } from "@/constants";
import { APP_ROUTES } from "@/constants/routes";

export type AppRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export function isOperatorRole(role: string | null | undefined): boolean {
  return (
    role === USER_ROLES.SUPER_ADMIN ||
    role === USER_ROLES.PLATFORM_ADMIN ||
    role === USER_ROLES.PLATFORM_STAFF
  );
}

export function isSuperAdminRole(role: string | null | undefined): boolean {
  return role === USER_ROLES.SUPER_ADMIN;
}

export function isPlatformAdminRole(role: string | null | undefined): boolean {
  return role === USER_ROLES.PLATFORM_ADMIN;
}

export function isPlatformStaffRole(role: string | null | undefined): boolean {
  return role === USER_ROLES.PLATFORM_STAFF;
}

export function isProviderBoundRole(role: string | null | undefined): boolean {
  return isPlatformAdminRole(role) || isPlatformStaffRole(role);
}

export function isOrgWideRole(role: string | null | undefined): boolean {
  return role === USER_ROLES.ADMIN || isOperatorRole(role);
}

export function isTenantRole(role: string | null | undefined): boolean {
  return (
    role === USER_ROLES.ADMIN ||
    role === USER_ROLES.MANAGER ||
    role === USER_ROLES.STAFF ||
    role === USER_ROLES.FINANCE
  );
}

export function landingRouteForRole(role: string | null | undefined): string {
  if (isSuperAdminRole(role)) return APP_ROUTES.PLATFORM;
  if (isProviderBoundRole(role)) return APP_ROUTES.ORGANIZATIONS;
  return APP_ROUTES.DASHBOARD;
}
