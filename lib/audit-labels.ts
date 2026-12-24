import { ENUM_LABELS } from "@/constants";

type AuditLabel = {
  action: string;
  page: string;
  entity: string;
};

const ACTION_LABELS: Record<string, AuditLabel> = {
  "asset.create": { action: "Created asset", page: "Assets", entity: "Asset" },
  "asset.edit": { action: "Updated asset", page: "Assets", entity: "Asset" },
  "asset.profile.update": { action: "Updated asset profile", page: "Assets", entity: "Asset" },
  "asset.depreciation.update": { action: "Updated depreciation", page: "Assets", entity: "Asset" },
  "asset.dispose": { action: "Disposed asset", page: "Assets", entity: "Asset" },
  "asset.import": { action: "Imported assets", page: "Assets", entity: "Asset" },
  "asset.photo.upload": { action: "Uploaded asset photo", page: "Assets", entity: "Asset" },
  "asset.document.upload": { action: "Uploaded asset document", page: "Assets", entity: "Document" },
  "asset.movement.create": { action: "Recorded asset movement", page: "Locations", entity: "Movement" },
  "asset.request.create": { action: "Submitted asset request", page: "Requests", entity: "Request" },
  "asset.request.review": { action: "Reviewed asset request", page: "Requests", entity: "Request" },
  "asset.request.fulfill": { action: "Fulfilled asset request", page: "Requests", entity: "Request" },
  "document.repository.upload": { action: "Uploaded document", page: "Documents", entity: "Document" },
  "document.type.update": { action: "Updated document", page: "Documents", entity: "Document" },
  "document.delete": { action: "Deleted document", page: "Documents", entity: "Document" },
  "maintenance.create": { action: "Logged maintenance service", page: "Maintenance", entity: "Maintenance" },
  "maintenance.update": { action: "Updated maintenance record", page: "Maintenance", entity: "Maintenance" },
  "maintenance.delete": { action: "Deleted maintenance record", page: "Maintenance", entity: "Maintenance" },
  "maintenance.document.upload": { action: "Uploaded maintenance invoice", page: "Maintenance", entity: "Document" },
  "condition-flag.create": { action: "Created condition flag", page: "Maintenance", entity: "Condition flag" },
  "condition-flag.resolve": { action: "Resolved condition flag", page: "Maintenance", entity: "Condition flag" },
  "branch.create": { action: "Created branch", page: "Settings", entity: "Branch" },
  "depreciation.policy.create": { action: "Created depreciation policy", page: "Settings", entity: "Policy" },
  "depreciation.policy.update": { action: "Updated depreciation policy", page: "Settings", entity: "Policy" },
  "replacement.recompute": { action: "Recalculated replacements", page: "Replacement", entity: "Replacement" },
  "replacement.disposal.acknowledge": { action: "Acknowledged disposal", page: "Replacement", entity: "Replacement" },
  "reports.export": { action: "Exported report", page: "Reports", entity: "Report" },
  "user.create": { action: "Created user", page: "Users", entity: "User" },
  "user.activate": { action: "Reactivated user", page: "Users", entity: "User" },
  "user.deactivate": { action: "Deactivated user", page: "Users", entity: "User" },
  "user.delete": { action: "Deleted user", page: "Users", entity: "User" },
  "operator.create": { action: "Created operator", page: "Platform", entity: "User" },
  "operator.activate": { action: "Reactivated operator", page: "Platform", entity: "User" },
  "operator.deactivate": { action: "Deactivated operator", page: "Platform", entity: "User" },
  "staff.assign": { action: "Assigned staff organizations", page: "Organizations", entity: "User" },
  "user.password_reset_requested": { action: "Requested password reset", page: "Users", entity: "User" },
  "offline.sync": { action: "Synced offline changes", page: "System", entity: "Sync" },
  "workorder.create": { action: "Created work order", page: "Maintenance", entity: "Work order" },
  "campaign.create": { action: "Created campaign", page: "Campaigns", entity: "Campaign" },
  "campaign.update": { action: "Updated campaign", page: "Campaigns", entity: "Campaign" },
  "campaign.activate": { action: "Activated campaign", page: "Campaigns", entity: "Campaign" },
  "campaign.assign": { action: "Assigned campaign officer", page: "Campaigns", entity: "Campaign" },
  "campaign.unassign": { action: "Removed campaign officer", page: "Campaigns", entity: "Campaign" },
  "campaign.verify": { action: "Recorded verification", page: "Campaigns", entity: "Verification" },
  "campaign.status": { action: "Changed campaign status", page: "Campaigns", entity: "Campaign" },
  "campaign.export": { action: "Exported campaign", page: "Campaigns", entity: "Campaign" },
  "exception.open": { action: "Opened exception", page: "Exceptions", entity: "Exception" },
  "exception.transition": { action: "Updated exception", page: "Exceptions", entity: "Exception" },
  "exception.evidence": { action: "Uploaded exception evidence", page: "Exceptions", entity: "Exception" },
  "org.enroll.direct": { action: "Enrolled direct organization", page: "Platform", entity: "Organization" },
  "org.create": { action: "Enrolled organization", page: "Organizations", entity: "Organization" },
  "billing.catalog.update": { action: "Updated price catalog", page: "Platform", entity: "Price catalog" },
  "billing.package.create": { action: "Created price package", page: "Platform", entity: "Price package" },
  "billing.package.update": { action: "Updated price package", page: "Platform", entity: "Price package" },
  "billing.account.update": { action: "Updated billing account", page: "Platform", entity: "Billing account" },
  "billing.invoice.generate": { action: "Generated subscription invoice", page: "Platform", entity: "Invoice" },
  "billing.invoice.extra": { action: "Added extra charge", page: "Platform", entity: "Invoice" },
  "billing.invoice.issue": { action: "Issued invoice", page: "Platform", entity: "Invoice" },
  "billing.invoice.paid": { action: "Marked invoice paid", page: "Platform", entity: "Invoice" },
  "billing.invoice.void": { action: "Voided invoice", page: "Platform", entity: "Invoice" },
};

const ENTITY_TYPE_LABELS: Record<string, string> = {
  Asset: "Asset",
  AssetDocument: "Document",
  AssetRequest: "Request",
  MaintenanceRecord: "Maintenance",
  ConditionFlag: "Condition flag",
  Branch: "Branch",
  User: "User",
  DepreciationPolicy: "Policy",
  ReplacementEvaluation: "Replacement",
  PriceCatalog: "Price catalog",
  PricePackage: "Price package",
  BillingAccount: "Billing account",
  Invoice: "Invoice",
};

export function describeAuditAction(action: string, entityType: string): AuditLabel {
  const mapped = ACTION_LABELS[action];
  if (mapped) return mapped;

  const page = action.includes(".")
    ? action.split(".")[0]!.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase())
    : "System";
  return {
    action: action
      .split(".")
      .join(" ")
      .replace(/-/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase()),
    page,
    entity: ENTITY_TYPE_LABELS[entityType] ?? entityType,
  };
}

export function formatAuditEntityType(entityType: string) {
  return ENTITY_TYPE_LABELS[entityType] ?? entityType;
}

export function formatAuditAssetLabel(metadata: unknown, entityType: string, entityId: string | null) {
  if (metadata && typeof metadata === "object" && metadata !== null) {
    const record = metadata as Record<string, unknown>;
    if (typeof record.assetName === "string" && record.assetName.trim()) return record.assetName;
    if (typeof record.ain === "string" && record.ain.trim()) return record.ain;
    if (typeof record.fileName === "string" && record.fileName.trim()) return record.fileName;
    if (typeof record.displayName === "string" && record.displayName.trim()) return record.displayName;
  }
  if (entityType === "Asset" && entityId) return entityId.slice(0, 8);
  return "—";
}

export function formatStatusLabel(status: string) {
  return ENUM_LABELS.assetStatus[status] ?? status;
}
