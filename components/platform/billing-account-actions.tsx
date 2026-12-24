"use client";

import { useState } from "react";
import { FilePlus, MoreHorizontal, Pencil, Receipt } from "lucide-react";
import { toast } from "sonner";
import {
  addExtraChargeAction,
  generateSubscriptionInvoiceAction,
  updateBillingAccountAction,
} from "@/app/(platform)/platform/billing-actions";
import { BILLING_ACCOUNT_STATUS, BILLING_CYCLE } from "@/constants";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import { PendingForm } from "@/components/shared/pending-form";
import { SubmitButton } from "@/components/shared/submit-button";
import { SetupTextField } from "@/components/settings/setup-create-modal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function BillingAccountActions({
  account,
}: {
  account: {
    id: string;
    name: string;
    customerType: string;
    cycle: string;
    status: string;
    customMonthlyFee: number | null;
    overrideFirstOrgMonthly: number | null;
    overrideExtraOrgMonthly: number | null;
  };
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [extraOpen, setExtraOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function generateInvoice() {
    setPending(true);
    try {
      const formData = new FormData();
      formData.set("billingAccountId", account.id);
      await generateSubscriptionInvoiceAction(formData);
      setGenerateOpen(false);
      toast.success("Draft subscription invoice created.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate invoice.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex justify-end">
      <ConfirmActionDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        title={`Generate invoice for ${account.name}?`}
        description="This creates a draft subscription invoice from the current catalog and usage."
        confirmLabel="Generate"
        pendingLabel="Generating..."
        pending={pending}
        onConfirm={() => generateInvoice()}
      />
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit billing for {account.name}</DialogTitle>
          </DialogHeader>
          <PendingForm
            action={updateBillingAccountAction}
            schemaName="updateBillingAccount"
            successMessage="Billing account saved."
            onSuccess={() => setEditOpen(false)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="grid gap-3">
              <input type="hidden" name="billingAccountId" value={account.id} />
              <label className="grid gap-1 text-sm font-medium">
                Cycle
                <select name="cycle" defaultValue={account.cycle} className="h-9 rounded-md border border-navy-200 px-3">
                  <option value={BILLING_CYCLE.MONTHLY}>Monthly</option>
                  <option value={BILLING_CYCLE.ANNUAL}>Annual</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Status
                <select name="status" defaultValue={account.status} className="h-9 rounded-md border border-navy-200 px-3">
                  <option value={BILLING_ACCOUNT_STATUS.ACTIVE}>Active</option>
                  <option value={BILLING_ACCOUNT_STATUS.PAST_DUE}>Past due</option>
                  <option value={BILLING_ACCOUNT_STATUS.SUSPENDED}>Suspended</option>
                </select>
              </label>
              {account.customerType === "DIRECT" ? (
                <SetupTextField
                  name="customMonthlyFee"
                  label="Custom monthly fee"
                  type="number"
                  defaultValue={account.customMonthlyFee == null ? "" : String(account.customMonthlyFee)}
                />
              ) : (
                <>
                  <SetupTextField
                    name="overrideFirstOrgMonthly"
                    label="Override first organization monthly"
                    type="number"
                    defaultValue={account.overrideFirstOrgMonthly == null ? "" : String(account.overrideFirstOrgMonthly)}
                  />
                  <SetupTextField
                    name="overrideExtraOrgMonthly"
                    label="Override extra organization monthly"
                    type="number"
                    defaultValue={account.overrideExtraOrgMonthly == null ? "" : String(account.overrideExtraOrgMonthly)}
                  />
                </>
              )}
            </DialogBody>
            <DialogFooter>
              <SubmitButton idleLabel="Save account" pendingLabel="Saving..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
            </DialogFooter>
          </PendingForm>
        </DialogContent>
      </Dialog>
      <Dialog open={extraOpen} onOpenChange={setExtraOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add extra charge</DialogTitle>
          </DialogHeader>
          <PendingForm
            action={addExtraChargeAction}
            schemaName="extraCharge"
            successMessage="Draft extra charge created."
            onSuccess={() => setExtraOpen(false)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="grid gap-3">
              <input type="hidden" name="billingAccountId" value={account.id} />
              <SetupTextField name="description" label="Description" required />
              <SetupTextField name="amount" label="Amount" type="number" required />
              <SetupTextField name="notes" label="Notes" />
            </DialogBody>
            <DialogFooter>
              <SubmitButton idleLabel="Add charge" pendingLabel="Saving..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
            </DialogFooter>
          </PendingForm>
        </DialogContent>
      </Dialog>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" className="h-8 w-8 cursor-pointer border-navy-200" aria-label="Billing account actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem className="cursor-pointer" onSelect={() => setEditOpen(true)}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit account
          </DropdownMenuItem>
          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={(event) => {
              event.preventDefault();
              setMenuOpen(false);
              setGenerateOpen(true);
            }}
          >
            <FilePlus className="mr-2 h-4 w-4" />
            Generate invoice
          </DropdownMenuItem>
          <DropdownMenuItem className="cursor-pointer" onSelect={() => setExtraOpen(true)}>
            <Receipt className="mr-2 h-4 w-4" />
            Extra charge
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
