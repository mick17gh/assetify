"use client";

import { useState } from "react";
import { updatePlatformFeatureDefaultsAction } from "@/app/(platform)/organizations/actions";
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

export function PlatformFeatureDefaultsForm({ qrLocationScanning }: { qrLocationScanning: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="cursor-pointer border-navy-200">
          Feature defaults
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Global feature defaults</DialogTitle>
        </DialogHeader>
        <PendingForm
          action={updatePlatformFeatureDefaultsAction}
          schemaName="featureSettings"
          successMessage="Global feature defaults saved."
          onSuccess={() => setOpen(false)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                name="qrLocationScanning"
                value="true"
                defaultChecked={qrLocationScanning}
                className="h-4 w-4 rounded border-navy-300 text-navy-700"
              />
              Enable QR location scanning for newly enrolled organizations
            </label>
          </DialogBody>
          <DialogFooter>
            <SubmitButton idleLabel="Save defaults" pendingLabel="Saving..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
          </DialogFooter>
        </PendingForm>
      </DialogContent>
    </Dialog>
  );
}
