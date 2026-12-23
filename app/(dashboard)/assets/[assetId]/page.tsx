import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { DetailTabsLoading } from "@/components/shared/detail-page-loading";
import { db } from "@/lib/db";
import { getRequiredSession } from "@/lib/session";
import { getAssetScopeWhere, requireOrganizationId } from "@/lib/scoping";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AssetDetailsTabsPanel } from "@/components/assets/asset-details-tabs-panel";
import { AssetDetailsActions } from "@/components/assets/asset-details-actions";
import { PrintAssetTagButton } from "@/components/assets/print-asset-tag-button";
import { AssetQrPreview } from "@/components/assets/asset-qr-preview";
import { isQrLocationScanningEnabled } from "@/lib/organization-settings";
import { calculateAssetValuation } from "@/lib/depreciation-service";
import { hasPermission } from "@/lib/permissions";
import { isOrgWideRole } from "@/lib/roles";
import { APP_ROUTES, ENUM_LABELS, PERMISSION_KEYS, USER_ROLES } from "@/constants";

export default async function AssetDetailsPage({ params }: { params: Promise<{ assetId: string }> }) {
  const [{ assetId }, session] = await Promise.all([params, getRequiredSession()]);
  const canUploadDocuments = hasPermission(session.role, PERMISSION_KEYS.DOCUMENT_WRITE);
  const canEditCategoryAndCost = isOrgWideRole(session.role);
  const scope = getAssetScopeWhere(session);

  const [asset, qrEnabled, categories] = await Promise.all([
    db.asset.findFirst({
      where: {
        id: assetId,
        ...scope,
      },
      include: {
        branch: true,
        department: true,
        room: true,
        shelf: true,
        vendor: true,
        custodian: true,
        category: true,
        organization: { select: { maintenanceCostThresholdPercent: true } },
        photos: { orderBy: { createdAt: "desc" }, take: 1 },
        acknowledgements: { orderBy: { createdAt: "desc" }, take: 1, include: { user: { select: { name: true } } } },
        disposalRecommendations: { orderBy: { recommendedAt: "desc" }, take: 1 },
        replacementEvaluations: { orderBy: { calculatedAt: "desc" }, take: 1 },
      },
    }),
    session.organizationId ? isQrLocationScanningEnabled(session.organizationId) : Promise.resolve(false),
    db.category.findMany({
      where: { organizationId: requireOrganizationId(session) },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  if (!asset) notFound();

  const depreciationPolicy = await db.depreciationPolicy.findFirst({
    where: {
      organizationId: requireOrganizationId(session),
      categoryId: asset.categoryId,
    },
  });

  const valuation = calculateAssetValuation(
    {
      purchaseDate: asset.purchaseDate,
      purchaseCost: asset.purchaseCost,
      categoryName: asset.category.name,
      depreciationUsefulLifeYears: asset.depreciationUsefulLifeYears,
      depreciationSalvageValue: asset.depreciationSalvageValue,
      depreciationMethodOverride: asset.depreciationMethodOverride,
    },
    depreciationPolicy
      ? {
          method: depreciationPolicy.method,
          usefulLifeYears: depreciationPolicy.usefulLifeYears,
          salvagePercent: Number(depreciationPolicy.salvagePercent),
          decliningRatePercent:
            depreciationPolicy.decliningRatePercent != null
              ? Number(depreciationPolicy.decliningRatePercent)
              : null,
        }
      : null,
  );

  const latestAck = asset.acknowledgements[0];
  const overviewBase = {
    status: asset.status,
    condition: asset.condition,
    serialNumber: asset.serialNumber,
    manufacturer: asset.manufacturer || "N/A",
    modelName: asset.modelName || "N/A",
    existingAssetNumber: asset.existingAssetNumber || "N/A",
    assignmentType: asset.assignmentType ? ENUM_LABELS.assignmentType[asset.assignmentType] : "N/A",
    expectedReturn: asset.expectedReturnDate ? asset.expectedReturnDate.toLocaleDateString() : "N/A",
    acknowledgement: latestAck
      ? latestAck.status === "PENDING"
        ? `Pending acceptance by ${latestAck.user.name}`
        : `${latestAck.method ? ENUM_LABELS.acknowledgementMethod[latestAck.method] : "Accepted"} by ${latestAck.user.name}${latestAck.acceptedAt ? ` on ${latestAck.acceptedAt.toLocaleString()}` : ""}`
      : "None",
    category: asset.category.name,
    branch: asset.branch.name,
    department: asset.department?.name ?? "N/A",
    room: asset.room?.name ?? "N/A",
    shelf: asset.shelf?.name ?? "N/A",
    custodian: asset.custodian?.name ?? "Unassigned",
    vendor: asset.vendor?.name ?? "N/A",
    purchaseDate: asset.purchaseDate.toLocaleDateString(),
    purchaseCost: Number(asset.purchaseCost).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    warrantyExpiry: asset.warrantyExpiryDate ? asset.warrantyExpiryDate.toLocaleDateString() : "N/A",
    poNumber: asset.poNumber || "N/A",
    invoiceNumber: asset.invoiceNumber || "N/A",
    invoiceUrl: asset.invoiceUrl || "N/A",
    capitalizedDate: asset.capitalizedDate ? asset.capitalizedDate.toLocaleDateString() : "N/A",
    ownershipType: ENUM_LABELS.ownershipType[asset.ownershipType] ?? asset.ownershipType,
    lessorName: asset.lessorName || "N/A",
    leaseWindow:
      asset.leaseStartDate || asset.leaseEndDate
        ? `${asset.leaseStartDate ? asset.leaseStartDate.toLocaleDateString() : "?"} → ${asset.leaseEndDate ? asset.leaseEndDate.toLocaleDateString() : "?"}`
        : "N/A",
    leaseMonthlyCost:
      asset.leaseMonthlyCost != null
        ? Number(asset.leaseMonthlyCost).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : "N/A",
  };

  const disposalRec = asset.disposalRecommendations[0];
  const replacement = asset.replacementEvaluations[0];
  const disposalPipeline = {
    recommendationState: disposalRec ? ENUM_LABELS.recommendationState[disposalRec.state] ?? disposalRec.state : null,
    approvalStatus: disposalRec
      ? ENUM_LABELS.disposalApprovalStatus[disposalRec.approvalStatus] ?? disposalRec.approvalStatus
      : null,
    recommendedAction: disposalRec?.recommendedAction ?? null,
    reason: disposalRec?.reason ?? null,
    replacementState: replacement
      ? ENUM_LABELS.recommendationState[replacement.state] ?? replacement.state
      : null,
    recommendedReplaceDate: replacement ? replacement.recommendedReplaceDate.toLocaleDateString() : null,
  };

  return (
    <div>
      <div className="mb-3">
        <Button variant="ghost" asChild className="cursor-pointer px-0 text-navy-800 hover:bg-transparent">
          <Link href={APP_ROUTES.ASSETS} prefetch>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Assets
          </Link>
        </Button>
      </div>
      <PageHeader
        title="Asset Details"
        description={`Comprehensive profile for ${asset.name} (${asset.ain})`}
        action={
          <div className="flex flex-wrap gap-2">
            {qrEnabled ? <PrintAssetTagButton assetId={asset.id} /> : null}
            <AssetDetailsActions
              assetId={asset.id}
              initialName={asset.name}
              initialDescription={asset.description ?? ""}
              initialManufacturer={asset.manufacturer ?? ""}
              initialModelName={asset.modelName ?? ""}
              initialExistingAssetNumber={asset.existingAssetNumber ?? ""}
              initialStatus={asset.status}
              initialCondition={asset.condition}
              initialCategoryId={asset.categoryId}
              initialPurchaseCost={Number(asset.purchaseCost).toFixed(2)}
              initialAin={asset.ain}
              initialSerialNumber={asset.serialNumber}
              procurement={{
                poNumber: asset.poNumber ?? "",
                invoiceNumber: asset.invoiceNumber ?? "",
                invoiceUrl: asset.invoiceUrl ?? "",
                capitalizedDate: asset.capitalizedDate ? asset.capitalizedDate.toISOString().slice(0, 10) : "",
                ownershipType: asset.ownershipType,
                lessorName: asset.lessorName ?? "",
                leaseStartDate: asset.leaseStartDate ? asset.leaseStartDate.toISOString().slice(0, 10) : "",
                leaseEndDate: asset.leaseEndDate ? asset.leaseEndDate.toISOString().slice(0, 10) : "",
                leaseMonthlyCost:
                  asset.leaseMonthlyCost != null ? Number(asset.leaseMonthlyCost).toFixed(2) : "",
              }}
              categories={categories.map((category) => ({ id: category.id, label: category.name }))}
              canEditCategoryAndCost={canEditCategoryAndCost}
              canApproveDisposal={hasPermission(session.role, PERMISSION_KEYS.ASSET_APPROVE)}
              disposalApproval={asset.disposalRecommendations[0]?.approvalStatus ?? null}
              recommendedSalePrice={valuation.recommendedSalePrice}
              depreciationUsefulLifeYears={asset.depreciationUsefulLifeYears ? String(asset.depreciationUsefulLifeYears) : ""}
              depreciationSalvageValue={asset.depreciationSalvageValue ? String(asset.depreciationSalvageValue) : ""}
              depreciationMethodOverride={asset.depreciationMethodOverride ?? ""}
            />
          </div>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-5">
          <Card className="border-navy-200 shadow-sm">
            <CardContent className="grid gap-5 pt-6 md:grid-cols-[260px_1fr]">
              <div className="rounded-xl border border-navy-100 bg-gradient-to-br from-navy-50 to-white p-4">
                {asset.photos[0]?.url ? (
                  <Image
                    src={asset.photos[0].url}
                    alt={`${asset.name} photo`}
                    width={400}
                    height={170}
                    className="h-[170px] w-full rounded-lg border border-navy-100 object-cover"
                    unoptimized
                    priority
                  />
                ) : (
                  <div className="flex h-[170px] items-center justify-center rounded-lg border border-navy-100 bg-white text-sm text-navy-900/55">
                    No photo uploaded
                  </div>
                )}
                <div className="mt-3">
                  <p className="font-semibold text-navy-950">{asset.name}</p>
                  <p className="text-sm text-navy-900/65">{asset.serialNumber}</p>
                </div>
              </div>
              <div>
                <div className="mb-3 flex items-center gap-2">
                  <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">{asset.status}</Badge>
                  <Badge variant="secondary">{asset.condition}</Badge>
                </div>
                <p className="text-sm text-navy-900/75">
                  {asset.description || "No description provided for this asset yet."}
                </p>
                <div className="mt-4 grid gap-3 text-sm md:grid-cols-2">
                  <div className="rounded-lg border border-navy-100 bg-white p-3">
                    <p className="text-xs text-navy-900/60">Category</p>
                    <p className="font-medium text-navy-950">{asset.category.name}</p>
                  </div>
                  <div className="rounded-lg border border-navy-100 bg-white p-3">
                    <p className="text-xs text-navy-900/60">Purchase Cost</p>
                    <p className="font-medium text-navy-950">
                      {Number(asset.purchaseCost).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                  <div className="rounded-lg border border-navy-100 bg-white p-3">
                    <p className="text-xs text-navy-900/60">Current Value</p>
                    <p className="font-medium text-navy-950">
                      GHS{" "}
                      {valuation.currentValue.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                  <div className="rounded-lg border border-navy-100 bg-white p-3">
                    <p className="text-xs text-navy-900/60">Recommended Sale Price</p>
                    <p className="font-medium text-navy-950">
                      GHS{" "}
                      {valuation.recommendedSalePrice.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                  <div className="rounded-lg border border-navy-100 bg-white p-3">
                    <p className="text-xs text-navy-900/60">Age</p>
                    <p className="font-medium text-navy-950">{valuation.ageMonths} months</p>
                  </div>
                  <div className="rounded-lg border border-navy-100 bg-white p-3">
                    <p className="text-xs text-navy-900/60">Depreciation Applied</p>
                    <p className="font-medium text-navy-950">
                      GHS{" "}
                      {valuation.accumulatedDepreciation.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Suspense fallback={<DetailTabsLoading />}>
            <AssetDetailsTabsPanel
              assetId={asset.id}
              purchaseCost={Number(asset.purchaseCost)}
              thresholdPercent={asset.organization.maintenanceCostThresholdPercent}
              valuation={{
                currentValue: valuation.currentValue,
                accumulatedDepreciation: valuation.accumulatedDepreciation,
                recommendedSalePrice: valuation.recommendedSalePrice,
              }}
              canUploadDocuments={canUploadDocuments}
              overviewBase={overviewBase}
              disposalPipeline={disposalPipeline}
            />
          </Suspense>
        </div>

        <Card className="h-fit border-navy-200 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base text-navy-950">Specifications</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {qrEnabled ? <AssetQrPreview assetId={asset.id} ain={asset.ain} branchName={asset.branch.name} /> : null}
            <Spec label="AIN" value={asset.ain} />
            <Spec label="Branch" value={asset.branch.name} />
            <Spec label="Department" value={asset.department?.name ?? "N/A"} />
            <Spec label="Location" value={`${asset.room?.name ?? "N/A"} / ${asset.shelf?.name ?? "N/A"}`} />
            <Spec label="Vendor" value={asset.vendor?.name ?? "N/A"} />
            <Spec label="Custodian" value={asset.custodian?.name ?? "Unassigned"} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-2 rounded-lg border border-navy-100 bg-white p-2.5">
      <p className="text-xs text-navy-900/60">{label}</p>
      <p className="font-medium text-navy-950">{value}</p>
    </div>
  );
}
