"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { createOperatorAction } from "@/app/(platform)/organizations/actions";
import { USER_ROLES } from "@/constants";
import { EnumSelect } from "@/components/shared/enum-select";
import { SetupTextField } from "@/components/settings/setup-create-modal";
import { PendingForm } from "@/components/shared/pending-form";
import { SubmitButton } from "@/components/shared/submit-button";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/shared/field-error";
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

const OPERATOR_ROLES = {
  PLATFORM_ADMIN: USER_ROLES.PLATFORM_ADMIN,
  SUPER_ADMIN: USER_ROLES.SUPER_ADMIN,
};

export function CreateOperatorForm({
  providers,
}: {
  providers: Array<{ id: string; name: string }>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="cursor-pointer border-navy-200">
          <Plus className="mr-2 h-4 w-4" />
          Create operator
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create operator</DialogTitle>
        </DialogHeader>
        <PendingForm
          action={createOperatorAction}
          schemaName="createOperator"
          successMessage="Operator created."
          onSuccess={() => setOpen(false)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody className="grid gap-3 md:grid-cols-2">
            <p className="text-xs text-navy-900/60 md:col-span-2">
              Super Admin accounts stay unbound. Platform Admins must be assigned to a service provider.
            </p>
            <SetupTextField name="name" label="Name" required />
            <SetupTextField name="email" label="Email" type="email" required />
            <SetupTextField name="password" label="Temporary password" type="password" required minLength={8} />
            <EnumSelect
              name="role"
              label="Role"
              labelKey="userRole"
              values={OPERATOR_ROLES}
              defaultValue={USER_ROLES.PLATFORM_ADMIN}
              required
            />
            <div className="min-w-0 space-y-1">
              <Label htmlFor="serviceProviderId">Service provider</Label>
              <select
                id="serviceProviderId"
                name="serviceProviderId"
                className="h-9 w-full cursor-pointer rounded-md border border-navy-200 bg-white px-3 text-sm text-navy-950"
                defaultValue=""
              >
                <option value="">None (Super Admin only)</option>
                {providers.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.name}
                  </option>
                ))}
              </select>
              <FieldError name="serviceProviderId" />
            </div>
          </DialogBody>
          <DialogFooter>
            <SubmitButton idleLabel="Create operator" pendingLabel="Creating..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
          </DialogFooter>
        </PendingForm>
      </DialogContent>
    </Dialog>
  );
}
