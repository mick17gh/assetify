"use client";

import {
  createConditionFlagAction,
  createMaintenanceAction,
} from "@/app/(dashboard)/maintenance/actions";
import { SetupCreateModal, SetupTextField } from "@/components/settings/setup-create-modal";
import { EnumSelect } from "@/components/shared/enum-select";
import { AssetLookupSelect } from "@/components/shared/entity-lookups";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PickerOption } from "@/lib/lookups/types";
import { MAINTENANCE_STATUS, REPAIR_OUTCOME } from "@/constants";

const CONDITION_SEVERITY = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
} as const;

export function MaintenancePageActions({ assetSeed }: { assetSeed: PickerOption[] }) {
  return (
    <>
      <SetupCreateModal title="Log maintenance service" triggerLabel="Log Service" action={createMaintenanceAction} schemaName="createMaintenance">
        <AssetLookupSelect name="assetId" seed={assetSeed} required />
        <SetupTextField name="description" label="Description" required minLength={3} maxLength={2000} />
        <div className="min-w-0 space-y-1">
          <Label htmlFor="maintenance-notes">Notes</Label>
          <Textarea id="maintenance-notes" name="notes" maxLength={4000} placeholder="Additional notes (optional)" className="min-w-0" />
        </div>
        <SetupTextField name="serviceDate" label="Service date" type="date" required />
        <SetupTextField name="reportedDate" label="Date reported" type="date" />
        <SetupTextField name="sentDate" label="Date sent" type="date" />
        <SetupTextField name="actualReturnDate" label="Actual return" type="date" />
        <SetupTextField name="cost" label="Cost" placeholder="0.00" />
        <SetupTextField name="vendorName" label="Vendor name" maxLength={120} />
        <SetupTextField name="nextServiceDate" label="Next service date" type="date" />
        <label className="flex items-center gap-2 text-sm text-navy-900">
          <input type="checkbox" name="warrantyClaim" value="true" className="h-4 w-4" />
          Warranty claim
        </label>
        <EnumSelect name="repairOutcome" label="Repair outcome" labelKey="repairOutcome" values={REPAIR_OUTCOME} />
        <EnumSelect
          name="status"
          label="Status"
          labelKey="maintenanceStatus"
          values={MAINTENANCE_STATUS}
          defaultValue={MAINTENANCE_STATUS.COMPLETED}
          required
        />
      </SetupCreateModal>
      <SetupCreateModal title="Create condition flag" triggerLabel="Flag Condition" action={createConditionFlagAction} schemaName="createConditionFlag">
        <AssetLookupSelect name="assetId" seed={assetSeed} required />
        <SetupTextField name="title" label="Issue title" required minLength={2} maxLength={120} />
        <div className="min-w-0 space-y-1">
          <Label htmlFor="notes">Notes</Label>
          <Textarea id="notes" name="notes" maxLength={2000} placeholder="Additional details (optional)" className="min-w-0" />
        </div>
        <EnumSelect
          name="severity"
          label="Severity"
          labelKey="conditionSeverity"
          values={CONDITION_SEVERITY}
          defaultValue={CONDITION_SEVERITY.MEDIUM}
          required
        />
      </SetupCreateModal>
    </>
  );
}
