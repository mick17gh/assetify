"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { enrollDirectOrganizationAction } from "@/app/(platform)/organizations/actions";
import { ORGANIZATION_INDUSTRY, ORGANIZATION_TYPE } from "@/constants";
import { EnumSelect } from "@/components/shared/enum-select";
import { SetupTextField } from "@/components/settings/setup-create-modal";
import { PendingForm } from "@/components/shared/pending-form";
import { SubmitButton } from "@/components/shared/submit-button";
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

export function EnrollDirectOrganizationForm() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="cursor-pointer border-navy-200">
          <Plus className="mr-2 h-4 w-4" />
          Enroll direct organization
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Enroll direct organization</DialogTitle>
        </DialogHeader>
        <PendingForm
          action={enrollDirectOrganizationAction}
          schemaName="enrollOrganization"
          successMessage="Direct organization enrolled."
          onSuccess={() => setOpen(false)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody className="grid gap-3 md:grid-cols-2">
            <p className="text-xs text-navy-900/60 md:col-span-2">
              Direct organizations are billed by asset package. * Required
            </p>
            <SetupTextField name="name" label="Organization name" required />
            <EnumSelect name="organizationType" label="Type" labelKey="organizationType" values={ORGANIZATION_TYPE} />
            <EnumSelect name="industry" label="Industry" labelKey="organizationIndustry" values={ORGANIZATION_INDUSTRY} />
            <SetupTextField name="primaryContactName" label="Primary contact" />
            <SetupTextField name="contactEmail" label="Contact email" type="email" />
            <SetupTextField name="contactPhone" label="Contact phone" />
            <SetupTextField name="address" label="Address" />
            <SetupTextField name="branchName" label="First branch name" required />
            <SetupTextField name="branchCode" label="First branch code" required />
            <SetupTextField name="adminName" label="Org admin name" required />
            <SetupTextField name="adminEmail" label="Org admin email" type="email" required />
            <SetupTextField name="adminPassword" label="Org admin temporary password" type="password" required minLength={8} />
          </DialogBody>
          <DialogFooter>
            <SubmitButton idleLabel="Enroll direct organization" pendingLabel="Enrolling..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
          </DialogFooter>
        </PendingForm>
      </DialogContent>
    </Dialog>
  );
}
