"use client";

import { updatePriceCatalogAction } from "@/app/(platform)/platform/billing-actions";
import { PendingForm } from "@/components/shared/pending-form";
import { SubmitButton } from "@/components/shared/submit-button";
import { SetupTextField } from "@/components/settings/setup-create-modal";

export function PriceCatalogForm({
  currency,
  annualDiscountPercent,
  providerFirstOrgMonthly,
  providerExtraOrgMonthly,
  providerFirstOnboarding,
  providerExtraOrgOnboarding,
  directOnboarding,
}: {
  currency: string;
  annualDiscountPercent: number;
  providerFirstOrgMonthly: number;
  providerExtraOrgMonthly: number;
  providerFirstOnboarding: number;
  providerExtraOrgOnboarding: number;
  directOnboarding: number;
}) {
  return (
    <PendingForm
      action={updatePriceCatalogAction}
      schemaName="updatePriceCatalog"
      successMessage="Price catalog saved."
      className="grid gap-3 md:grid-cols-2"
    >
      <SetupTextField name="currency" label="Currency" required defaultValue={currency} />
      <SetupTextField
        name="annualDiscountPercent"
        label="Annual discount percent"
        type="number"
        required
        defaultValue={String(annualDiscountPercent)}
      />
      <SetupTextField
        name="providerFirstOrgMonthly"
        label="Provider first organization monthly"
        type="number"
        required
        defaultValue={String(providerFirstOrgMonthly)}
      />
      <SetupTextField
        name="providerExtraOrgMonthly"
        label="Provider extra organization monthly"
        type="number"
        required
        defaultValue={String(providerExtraOrgMonthly)}
      />
      <SetupTextField
        name="providerFirstOnboarding"
        label="Provider + first organization onboarding"
        type="number"
        required
        defaultValue={String(providerFirstOnboarding)}
      />
      <SetupTextField
        name="providerExtraOrgOnboarding"
        label="Additional provider organization onboarding"
        type="number"
        required
        defaultValue={String(providerExtraOrgOnboarding)}
      />
      <SetupTextField
        name="directOnboarding"
        label="Direct organization onboarding"
        type="number"
        required
        defaultValue={String(directOnboarding)}
      />
      <div className="md:col-span-2">
        <SubmitButton idleLabel="Save prices" pendingLabel="Saving..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
      </div>
    </PendingForm>
  );
}
