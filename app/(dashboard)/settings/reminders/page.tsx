import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { EnumSelect } from "@/components/shared/enum-select";
import { SetupTextField } from "@/components/settings/setup-create-modal";
import { SubmitButton } from "@/components/shared/submit-button";
import { PageLoading } from "@/components/shared/page-loading";
import { Card, CardContent } from "@/components/ui/card";
import { REMINDER_TYPE } from "@/constants";
import { getRequiredSession } from "@/lib/session";
import { getOrganizationSettings } from "@/lib/organization-settings";
import { updateReminderSettingsAction } from "../actions";
import { PendingForm } from "@/components/shared/pending-form";
import { FormLegend } from "@/components/shared/form-legend";

async function RemindersForm() {
  const session = await getRequiredSession();
  const settings = session.organizationId ? await getOrganizationSettings(session.organizationId) : {};
  const warrantyDays = settings.reminders?.[REMINDER_TYPE.WARRANTY_EXPIRY] ?? 30;

  return (
    <Card className="border-navy-200 shadow-sm">
      <CardContent className="pt-6">
        <PendingForm action={updateReminderSettingsAction} schemaName="reminderSettings" successMessage="Reminder settings saved." className="max-w-md space-y-3">
          <FormLegend />
          <EnumSelect
            name="reminderType"
            label="Reminder type"
            labelKey="reminderType"
            values={REMINDER_TYPE}
            defaultValue={REMINDER_TYPE.WARRANTY_EXPIRY}
            required
          />
          <SetupTextField name="daysBefore" label="Days before event" type="number" required defaultValue={String(warrantyDays)} />
          <SubmitButton idleLabel="Save reminder settings" pendingLabel="Saving..." className="h-10 w-full cursor-pointer sm:h-9 sm:w-auto" />
        </PendingForm>
      </CardContent>
    </Card>
  );
}

export default function RemindersSettingsPage() {
  return (
    <div>
      <PageHeader title="Reminders" description="Configure reminder lead times by type." />
      <Suspense fallback={<PageLoading rows={3} />}>
        <RemindersForm />
      </Suspense>
    </div>
  );
}
