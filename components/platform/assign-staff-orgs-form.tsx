"use client";

import { useState } from "react";
import { Building2, MoreHorizontal } from "lucide-react";
import { assignStaffOrganizationsAction } from "@/app/(platform)/organizations/actions";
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
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AssignStaffOrgsForm({
  userId,
  staffName,
  organizations,
  assignedIds,
}: {
  userId: string;
  staffName: string;
  organizations: Array<{ id: string; name: string }>;
  assignedIds: string[];
}) {
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex justify-end">
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8 cursor-pointer border-navy-200"
            aria-label={`Actions for ${staffName}`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={(event) => {
              event.preventDefault();
              setMenuOpen(false);
              setOpen(true);
            }}
          >
            <Building2 className="mr-2 h-4 w-4" />
            Assign organizations
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign organizations to {staffName}</DialogTitle>
          </DialogHeader>
          <PendingForm
            action={assignStaffOrganizationsAction}
            successMessage="Assigned organizations saved."
            onSuccess={() => setOpen(false)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="space-y-2">
              <input type="hidden" name="userId" value={userId} />
              {organizations.length === 0 ? (
                <p className="text-sm text-navy-900/70">No active organizations are available to assign.</p>
              ) : (
                organizations.map((org) => (
                  <label key={org.id} className="flex items-center gap-2 text-sm text-navy-900">
                    <input
                      type="checkbox"
                      name="organizationIds"
                      value={org.id}
                      defaultChecked={assignedIds.includes(org.id)}
                      className="cursor-pointer"
                    />
                    {org.name}
                  </label>
                ))
              )}
            </DialogBody>
            <DialogFooter>
              <SubmitButton idleLabel="Save assignments" pendingLabel="Saving..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
            </DialogFooter>
          </PendingForm>
        </DialogContent>
      </Dialog>
    </div>
  );
}
