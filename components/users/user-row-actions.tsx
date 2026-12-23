"use client";

import { useState } from "react";
import { Loader2, MoreHorizontal, Trash2, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import { deleteUserAction, setUserStatusAction } from "@/app/(dashboard)/users/actions";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UserRowActions({
  userId,
  userName,
  isActive,
  isSelf,
}: {
  userId: string;
  userName: string;
  isActive: boolean;
  isSelf: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (isSelf) return <span className="text-xs text-navy-900/50">You</span>;

  async function run(action: (formData: FormData) => Promise<void | unknown>, fields: Record<string, string>) {
    setPending(true);
    try {
      const formData = new FormData();
      for (const [key, value] of Object.entries(fields)) formData.set(key, value);
      await action(formData);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed.");
      return false;
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex justify-end">
      <ConfirmActionDialog
        open={statusOpen}
        onOpenChange={setStatusOpen}
        title={isActive ? `Deactivate ${userName}?` : `Reactivate ${userName}?`}
        description={
          isActive
            ? "This user will not be able to sign in until they are reactivated."
            : "This user will be able to sign in again."
        }
        confirmLabel={isActive ? "Deactivate" : "Reactivate"}
        pendingLabel={isActive ? "Deactivating..." : "Reactivating..."}
        pending={pending}
        variant={isActive ? "destructive" : "default"}
        onConfirm={async () => {
          const ok = await run(setUserStatusAction, {
            userId,
            isActive: isActive ? "false" : "true",
          });
          if (ok) setStatusOpen(false);
        }}
      />
      <ConfirmActionDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${userName}?`}
        description="This removes the user account. Users with assigned assets or activity history cannot be deleted."
        confirmLabel="Delete"
        pendingLabel="Deleting..."
        pending={pending}
        variant="destructive"
        onConfirm={async () => {
          const ok = await run(deleteUserAction, { userId });
          if (ok) setDeleteOpen(false);
        }}
      />
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8 cursor-pointer border-navy-200"
            disabled={pending}
            aria-label={`Actions for ${userName}`}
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
              setStatusOpen(true);
            }}
          >
            {isActive ? <UserX className="mr-2 h-4 w-4" /> : <UserCheck className="mr-2 h-4 w-4" />}
            {isActive ? "Deactivate" : "Reactivate"}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="cursor-pointer text-red-700 focus:text-red-700"
            onSelect={(event) => {
              event.preventDefault();
              setMenuOpen(false);
              setDeleteOpen(true);
            }}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
