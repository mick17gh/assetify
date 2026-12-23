"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { enrollServiceProviderAction } from "@/app/(platform)/organizations/actions";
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

export function EnrollServiceProviderForm() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="cursor-pointer bg-navy-900 hover:bg-navy-950">
          <Plus className="mr-2 h-4 w-4" />
          Enroll service provider
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Enroll service provider</DialogTitle>
        </DialogHeader>
        <PendingForm
          action={enrollServiceProviderAction}
          schemaName="enrollServiceProvider"
          successMessage="Service provider enrolled."
          onSuccess={() => setOpen(false)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody className="grid gap-3 md:grid-cols-2">
            <p className="text-xs text-navy-900/60 md:col-span-2">* Required</p>
            <SetupTextField name="name" label="Service provider name" required />
            <SetupTextField name="primaryContactName" label="Primary contact" />
            <SetupTextField name="contactEmail" label="Contact email" type="email" />
            <SetupTextField name="contactPhone" label="Contact phone" />
            <SetupTextField name="adminName" label="Platform Admin name" required />
            <SetupTextField name="adminEmail" label="Platform Admin email" type="email" required />
            <SetupTextField name="adminPassword" label="Platform Admin temporary password" type="password" required minLength={8} />
          </DialogBody>
          <DialogFooter>
            <SubmitButton idleLabel="Enroll service provider" pendingLabel="Enrolling..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
          </DialogFooter>
        </PendingForm>
      </DialogContent>
    </Dialog>
  );
}
