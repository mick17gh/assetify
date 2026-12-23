"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { createAssetAction } from "@/app/(dashboard)/assets/actions";
import { ASSET_CONDITION, ASSET_STATUS } from "@/constants";
import { ProcurementLeaseFields } from "@/components/assets/procurement-lease-fields";
import { EnumSelect } from "@/components/shared/enum-select";
import { UserLookupSelect, VendorLookupSelect } from "@/components/shared/entity-lookups";
import { OptionalReferenceSelect, ReferenceSelect, type ReferenceOption } from "@/components/shared/reference-selects";
import { SetupTextField } from "@/components/settings/setup-create-modal";
import { SubmitButton } from "@/components/shared/submit-button";
import { PendingForm } from "@/components/shared/pending-form";
import { FormLegend } from "@/components/shared/form-legend";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { PickerOption } from "@/lib/lookups/types";

type LocationRefs = {
  departments: Array<{ id: string; name: string; branchId: string }>;
  rooms: Array<{ id: string; name: string; branchId: string }>;
  shelves: Array<{ id: string; name: string; roomId: string }>;
};

function summaryValue(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim() || "—";
}

export function CreateAssetModal({
  branches,
  regions,
  categories,
  vendorSeed,
  custodianSeed,
  locations,
}: {
  branches: ReferenceOption[];
  regions: ReferenceOption[];
  categories: ReferenceOption[];
  vendorSeed: PickerOption[];
  custodianSeed: PickerOption[];
  locations: LocationRefs;
}) {
  const [open, setOpen] = useState(false);
  const [review, setReview] = useState<Record<string, string> | null>(null);
  const [custodianLabel, setCustodianLabel] = useState("Unassigned");
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [regionId, setRegionId] = useState("");
  const [roomId, setRoomId] = useState("");
  const visibleBranches = useMemo(
    () => (regionId ? branches.filter((branch) => branch.regionId === regionId) : branches),
    [branches, regionId],
  );

  const departments = useMemo(
    () => locations.departments.filter((d) => d.branchId === branchId).map((d) => ({ id: d.id, label: d.name })),
    [locations.departments, branchId],
  );
  const rooms = useMemo(
    () => locations.rooms.filter((r) => r.branchId === branchId).map((r) => ({ id: r.id, label: r.name })),
    [locations.rooms, branchId],
  );
  const shelves = useMemo(
    () => locations.shelves.filter((s) => s.roomId === roomId).map((s) => ({ id: s.id, label: s.name })),
    [locations.shelves, roomId],
  );

  const categoryLabel = (id: string) => categories.find((item) => item.id === id)?.label ?? id;
  const branchLabel = (id: string) => branches.find((item) => item.id === id)?.label ?? id;
  const locationLabel = (formData: FormData) => {
    const departmentId = summaryValue(formData, "departmentId");
    const room = summaryValue(formData, "roomId");
    const shelf = summaryValue(formData, "shelfId");
    const department = locations.departments.find((item) => item.id === departmentId)?.name;
    const roomName = locations.rooms.find((item) => item.id === room)?.name;
    const shelfName = locations.shelves.find((item) => item.id === shelf)?.name;
    return [department, roomName, shelfName].filter(Boolean).join(" / ") || "—";
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setReview(null);
      }}
    >
      <DialogTrigger asChild>
        <Button className="bg-navy-900 hover:bg-navy-950 cursor-pointer">
          <Plus className="mr-2 h-4 w-4" />
          Add Asset
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{review ? "Confirm asset" : "Create Asset"}</DialogTitle>
        </DialogHeader>
        <PendingForm
          action={createAssetAction}
          onSuccess={() => {
            setOpen(false);
            setReview(null);
          }}
          successMessage="Asset created."
          className="flex min-h-0 flex-1 flex-col"
          schemaName="createAsset"
          onValidated={(formData) => {
            if (review) return true;
            setReview({
              ain: summaryValue(formData, "ain"),
              name: summaryValue(formData, "name"),
              purchaseCost: summaryValue(formData, "purchaseCost"),
              serialNumber: summaryValue(formData, "serialNumber"),
              category: categoryLabel(summaryValue(formData, "categoryId")),
              branch: branchLabel(summaryValue(formData, "branchId")),
              location: locationLabel(formData),
              custodian: custodianLabel,
              purchaseDate: summaryValue(formData, "purchaseDate"),
              status: summaryValue(formData, "status"),
              ownershipType: summaryValue(formData, "ownershipType"),
            });
            return false;
          }}
        >
          <DialogBody className="space-y-4 pb-2">
            {review ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                  Asset Number (AIN) cannot be changed after save. Placeholder AINs can still be replaced during
                  onboarding; a final AIN cannot.
                </div>
                <div className="grid gap-2 text-sm md:grid-cols-2">
                  {[
                    ["AIN", review.ain],
                    ["Asset name", review.name],
                    ["Cost", review.purchaseCost],
                    ["Serial", review.serialNumber],
                    ["Category", review.category],
                    ["Branch", review.branch],
                    ["Location", review.location],
                    ["Custodian", review.custodian],
                    ["Purchase date", review.purchaseDate],
                    ["Status", review.status],
                    ["Ownership", review.ownershipType],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-navy-100 bg-white p-3">
                      <p className="text-xs text-navy-900/60">{label}</p>
                      <p className="font-medium text-navy-950">{value}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <div className={review ? "hidden" : "grid gap-4 md:grid-cols-2"}>
              <div className="md:col-span-2">
                <FormLegend />
              </div>
              <SetupTextField name="ain" label="AIN" placeholder="HQ-VEH-000123" required pattern="[A-Za-z0-9-]{4,32}" />
              <SetupTextField name="serialNumber" label="Serial Number" required minLength={4} pattern="[A-Za-z0-9-]{4,50}" />
              <SetupTextField name="name" label="Asset Name" required minLength={2} />
              <SetupTextField name="manufacturer" label="Manufacturer" />
              <SetupTextField name="modelName" label="Model" />
              <SetupTextField name="existingAssetNumber" label="Existing asset number" />
              <SetupTextField name="purchaseDate" label="Purchase Date" type="date" required />
              <SetupTextField name="purchaseCost" label="Purchase Cost" required pattern="^\d+(\.\d{1,2})?$" />
              <SetupTextField name="warrantyExpiryDate" label="Warranty Expiry" type="date" />
              <ProcurementLeaseFields />
              <ReferenceSelect name="categoryId" label="Category" options={categories} required />
              <OptionalReferenceSelect
                name="regionFilter"
                label="Region"
                options={regions}
                value={regionId || "NONE"}
                onValueChange={(value) => {
                  const next = value === "NONE" ? "" : value;
                  setRegionId(next);
                  const allowed = next ? branches.filter((branch) => branch.regionId === next) : branches;
                  if (!allowed.some((branch) => branch.id === branchId)) setBranchId(allowed[0]?.id ?? "");
                }}
              />
              <ReferenceSelect
                name="branchId"
                label="Branch"
                options={visibleBranches}
                value={branchId}
                onValueChange={setBranchId}
                required
              />
              <OptionalReferenceSelect name="departmentId" label="Department" options={departments} />
              <ReferenceSelect name="roomId" label="Room" options={rooms} value={roomId} onValueChange={setRoomId} />
              <OptionalReferenceSelect name="shelfId" label="Shelf" options={shelves} />
              <VendorLookupSelect name="vendorId" seed={vendorSeed} allowNone />
              <UserLookupSelect
                name="custodianId"
                label="Custodian"
                seed={custodianSeed}
                allowNone
                onValueChange={(id) => {
                  const match = custodianSeed.find((item) => item.id === id);
                  setCustodianLabel(id ? (match?.label ?? "Selected custodian") : "Unassigned");
                }}
              />
              <EnumSelect
                name="status"
                label="Status"
                labelKey="assetStatus"
                values={ASSET_STATUS}
                defaultValue={ASSET_STATUS.PENDING_ONBOARDING}
              />
              <EnumSelect
                name="condition"
                label="Condition"
                labelKey="assetCondition"
                values={ASSET_CONDITION}
                defaultValue={ASSET_CONDITION.NEW}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            {review ? (
              <Button type="button" variant="outline" className="cursor-pointer" onClick={() => setReview(null)}>
                Go back
              </Button>
            ) : null}
            <SubmitButton
              idleLabel={review ? "Confirm & save" : "Save Asset"}
              pendingLabel="Saving..."
              className="w-full cursor-pointer bg-navy-900 hover:bg-navy-950 sm:w-auto"
            />
          </DialogFooter>
        </PendingForm>
      </DialogContent>
    </Dialog>
  );
}
