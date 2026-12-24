export const USER_ROLES = {
  SUPER_ADMIN: "SUPER_ADMIN",
  PLATFORM_ADMIN: "PLATFORM_ADMIN",
  PLATFORM_STAFF: "PLATFORM_STAFF",
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  STAFF: "STAFF",
  FINANCE: "FINANCE",
} as const;

export const TENANT_USER_ROLES = {
  ADMIN: USER_ROLES.ADMIN,
  MANAGER: USER_ROLES.MANAGER,
  STAFF: USER_ROLES.STAFF,
  FINANCE: USER_ROLES.FINANCE,
} as const;

export const REPORT_PERMISSION_KEYS = {
  VIEW: "reports:view",
  GENERATE: "reports:generate",
  EXPORT: "reports:export",
} as const;

export const REPORT_IDS_FOR_PERMISSIONS = [
  "executive-asset-overview",
  "asset-register-portfolio",
  "accountability-movement",
  "physical-verification",
  "condition-maintenance-warranty",
  "lifecycle-replacement-disposal",
  "exceptions-risk",
  "management-maturity",
  "asset-audit-trail",
  "system-security-audit",
  "depreciation-period-gl",
] as const;

export const PERMISSION_KEYS = {
  ASSET_READ: "asset:read",
  ASSET_WRITE: "asset:write",
  ASSET_REQUEST: "asset:request",
  ASSET_APPROVE: "asset:approve",
  DOCUMENT_READ: "document:read",
  DOCUMENT_WRITE: "document:write",
  LOCATION_UPDATE: "location:update",
  REPORT_READ: "report:read",
  REPORTS_VIEW: REPORT_PERMISSION_KEYS.VIEW,
  REPORTS_GENERATE: REPORT_PERMISSION_KEYS.GENERATE,
  REPORTS_EXPORT: REPORT_PERMISSION_KEYS.EXPORT,
  FINANCE_READ: "finance:read",
  USER_MANAGE: "user:manage",
  POLICY_MANAGE: "policy:manage",
  ORG_MANAGE: "org:manage",
  ORG_DIRECTORY: "org:directory",
  PROVIDER_REPORTS: "provider-reports:view",
  PLATFORM_MANAGE: "platform:manage",
  BILLING_READ: "billing:read",
} as const;

const ALL_REPORT_PERMS = REPORT_IDS_FOR_PERMISSIONS.map((id) => `reports:${id}`);
const MANAGER_REPORT_PERMS = REPORT_IDS_FOR_PERMISSIONS.filter((id) => id !== "system-security-audit").map(
  (id) => `reports:${id}`,
);
const FINANCE_REPORT_PERMS = [
  "executive-asset-overview",
  "asset-register-portfolio",
  "condition-maintenance-warranty",
  "lifecycle-replacement-disposal",
  "exceptions-risk",
  "depreciation-period-gl",
].map((id) => `reports:${id}`);

const ORG_ADMIN_PERMS = [...Object.values(PERMISSION_KEYS).filter((key) => key !== PERMISSION_KEYS.ORG_MANAGE && key !== PERMISSION_KEYS.ORG_DIRECTORY && key !== PERMISSION_KEYS.PROVIDER_REPORTS && key !== PERMISSION_KEYS.PLATFORM_MANAGE && key !== PERMISSION_KEYS.BILLING_READ), ...ALL_REPORT_PERMS];

export const ROLE_PERMISSIONS: Record<(typeof USER_ROLES)[keyof typeof USER_ROLES], readonly string[]> = {
  SUPER_ADMIN: [...ORG_ADMIN_PERMS, PERMISSION_KEYS.ORG_MANAGE, PERMISSION_KEYS.ORG_DIRECTORY, PERMISSION_KEYS.PROVIDER_REPORTS, PERMISSION_KEYS.PLATFORM_MANAGE, PERMISSION_KEYS.BILLING_READ],
  PLATFORM_ADMIN: [...ORG_ADMIN_PERMS, PERMISSION_KEYS.ORG_MANAGE, PERMISSION_KEYS.ORG_DIRECTORY, PERMISSION_KEYS.PROVIDER_REPORTS, PERMISSION_KEYS.BILLING_READ],
  PLATFORM_STAFF: [...ORG_ADMIN_PERMS, PERMISSION_KEYS.ORG_DIRECTORY, PERMISSION_KEYS.PROVIDER_REPORTS],
  ADMIN: [...ORG_ADMIN_PERMS, PERMISSION_KEYS.BILLING_READ],
  MANAGER: [
    PERMISSION_KEYS.ASSET_READ,
    PERMISSION_KEYS.ASSET_WRITE,
    PERMISSION_KEYS.ASSET_APPROVE,
    PERMISSION_KEYS.DOCUMENT_READ,
    PERMISSION_KEYS.DOCUMENT_WRITE,
    PERMISSION_KEYS.LOCATION_UPDATE,
    PERMISSION_KEYS.REPORT_READ,
    PERMISSION_KEYS.REPORTS_VIEW,
    PERMISSION_KEYS.REPORTS_GENERATE,
    PERMISSION_KEYS.REPORTS_EXPORT,
    ...MANAGER_REPORT_PERMS,
  ],
  STAFF: [
    PERMISSION_KEYS.ASSET_READ,
    PERMISSION_KEYS.ASSET_REQUEST,
    PERMISSION_KEYS.DOCUMENT_READ,
    PERMISSION_KEYS.LOCATION_UPDATE,
  ],
  FINANCE: [
    PERMISSION_KEYS.ASSET_READ,
    PERMISSION_KEYS.DOCUMENT_READ,
    PERMISSION_KEYS.REPORT_READ,
    PERMISSION_KEYS.REPORTS_VIEW,
    PERMISSION_KEYS.REPORTS_GENERATE,
    PERMISSION_KEYS.REPORTS_EXPORT,
    PERMISSION_KEYS.FINANCE_READ,
    PERMISSION_KEYS.BILLING_READ,
    ...FINANCE_REPORT_PERMS,
  ],
};
