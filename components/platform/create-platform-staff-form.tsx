"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { createPlatformStaffAction } from "@/app/(platform)/organizations/actions";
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

export function CreatePlatformStaffForm() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="cursor-pointer border-navy-200">
          <Plus className="mr-2 h-4 w-4" />
          Create Platform Staff
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Platform Staff</DialogTitle>
        </DialogHeader>
        <PendingForm
          action={createPlatformStaffAction}
          schemaName="createPlatformStaff"
          successMessage="Platform Staff created."
          onSuccess={() => setOpen(false)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody className="space-y-3">
            <p className="text-xs text-navy-900/60">* Required. Assign organizations after the account exists.</p>
            <SetupTextField name="name" label="Name" required />
            <SetupTextField name="email" label="Email" type="email" required />
            <SetupTextField name="password" label="Temporary password" type="password" required minLength={8} />
          </DialogBody>
          <DialogFooter>
            <SubmitButton idleLabel="Create staff" pendingLabel="Creating..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
          </DialogFooter>
        </PendingForm>
      </DialogContent>
    </Dialog>
  );
}
