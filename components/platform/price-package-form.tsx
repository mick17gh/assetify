"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { upsertPricePackageAction } from "@/app/(platform)/platform/billing-actions";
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

export function PricePackageForm({
  pack,
}: {
  pack?: {
    id: string;
    name: string;
    minAssets: number;
    maxAssets: number | null;
    monthlyFee: number;
    isCustom: boolean;
    isActive: boolean;
  };
}) {
  const [open, setOpen] = useState(false);
  const editing = Boolean(pack);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {editing ? (
          <Button variant="outline" size="sm" className="cursor-pointer border-navy-200">
            Edit
          </Button>
        ) : (
          <Button className="cursor-pointer bg-navy-900 hover:bg-navy-950">
            <Plus className="mr-2 h-4 w-4" />
            Add package
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit package" : "Add package"}</DialogTitle>
        </DialogHeader>
        <PendingForm
          action={upsertPricePackageAction}
          schemaName="upsertPricePackage"
          successMessage={editing ? "Package saved." : "Package added."}
          onSuccess={() => setOpen(false)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody className="grid gap-3">
            {pack ? <input type="hidden" name="id" value={pack.id} /> : null}
            <SetupTextField name="name" label="Package name" required defaultValue={pack?.name} />
            <SetupTextField name="minAssets" label="Minimum assets" type="number" required defaultValue={String(pack?.minAssets ?? 0)} />
            <SetupTextField
              name="maxAssets"
              label="Maximum assets"
              type="number"
              defaultValue={pack?.maxAssets == null ? "" : String(pack.maxAssets)}
            />
            <SetupTextField name="monthlyFee" label="Monthly fee" type="number" required defaultValue={String(pack?.monthlyFee ?? 0)} />
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" name="isCustom" value="true" defaultChecked={pack?.isCustom ?? false} className="h-4 w-4 rounded border-navy-300" />
              Custom / Enterprise pricing
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="hidden" name="isActive" value="false" />
              <input type="checkbox" name="isActive" value="true" defaultChecked={pack?.isActive ?? true} className="h-4 w-4 rounded border-navy-300" />
              Active
            </label>
          </DialogBody>
          <DialogFooter>
            <SubmitButton idleLabel={editing ? "Save package" : "Add package"} pendingLabel="Saving..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
          </DialogFooter>
        </PendingForm>
      </DialogContent>
    </Dialog>
  );
}
