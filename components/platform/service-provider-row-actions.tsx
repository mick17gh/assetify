"use client";

import { useState } from "react";
import { Loader2, MoreHorizontal, Pause, Play } from "lucide-react";
import { toast } from "sonner";
import { setServiceProviderStatusAction } from "@/app/(platform)/organizations/actions";
import { ConfirmActionDialog } from "@/components/platform/confirm-action-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function ServiceProviderRowActions({
  serviceProviderId,
  serviceProviderName,
  isActive,
}: {
  serviceProviderId: string;
  serviceProviderName: string;
  isActive: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function toggleStatus() {
    setPending(true);
    try {
      const formData = new FormData();
      formData.set("serviceProviderId", serviceProviderId);
      formData.set("isActive", isActive ? "false" : "true");
      await setServiceProviderStatusAction(formData);
      setConfirmOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex justify-end">
      <ConfirmActionDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={isActive ? `Suspend ${serviceProviderName}?` : `Activate ${serviceProviderName}?`}
        description={
          isActive
            ? "Platform Admins, Platform Staff, and tenant users for this provider will be frozen until it is reactivated."
            : "This provider's operators and tenant users will be able to sign in again."
        }
        confirmLabel={isActive ? "Suspend" : "Activate"}
        pendingLabel={isActive ? "Suspending..." : "Activating..."}
        pending={pending}
        variant={isActive ? "destructive" : "default"}
        onConfirm={() => toggleStatus()}
      />
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8 cursor-pointer border-navy-200"
            disabled={pending}
            aria-label="Service provider actions"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={(event) => {
              event.preventDefault();
              setMenuOpen(false);
              setConfirmOpen(true);
            }}
          >
            {isActive ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
            {isActive ? "Suspend" : "Activate"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
