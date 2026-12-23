"use client";

import { useState } from "react";
import { Loader2, MoreHorizontal, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import { setOperatorStatusAction } from "@/app/(platform)/organizations/actions";
import { ConfirmActionDialog } from "@/components/platform/confirm-action-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function OperatorRowActions({
  userId,
  operatorName,
  isActive,
  isSelf,
}: {
  userId: string;
  operatorName: string;
  isActive: boolean;
  isSelf: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (isSelf) return <span className="text-xs text-navy-900/50">You</span>;

  async function toggleStatus() {
    setPending(true);
    try {
      const formData = new FormData();
      formData.set("userId", userId);
      formData.set("isActive", isActive ? "false" : "true");
      await setOperatorStatusAction(formData);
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
        title={isActive ? `Deactivate ${operatorName}?` : `Reactivate ${operatorName}?`}
        description={
          isActive
            ? "This operator will not be able to sign in until they are reactivated."
            : "This operator will be able to sign in again."
        }
        confirmLabel={isActive ? "Deactivate" : "Reactivate"}
        pendingLabel={isActive ? "Deactivating..." : "Reactivating..."}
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
            aria-label="Operator actions"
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
            {isActive ? <UserX className="mr-2 h-4 w-4" /> : <UserCheck className="mr-2 h-4 w-4" />}
            {isActive ? "Deactivate" : "Reactivate"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
