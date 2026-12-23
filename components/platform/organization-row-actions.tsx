"use client";

import { useState } from "react";
import { Loader2, LogIn, MoreHorizontal, Pause, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteOrganizationAction, setOrganizationStatusAction, switchOrganizationAction } from "@/app/(platform)/organizations/actions";
import { ConfirmActionDialog } from "@/components/platform/confirm-action-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { clearPickerCaches } from "@/lib/lookups/picker-cache";

function isNextRedirect(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const digest = "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
  return digest.startsWith("NEXT_REDIRECT");
}

export function OrganizationRowActions({
  organizationId,
  organizationName,
  isActive,
  canDelete,
  canManage,
}: {
  organizationId: string;
  organizationName: string;
  isActive: boolean;
  canDelete: boolean;
  canManage: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const hasActions = isActive || canManage || canDelete;

  async function run(action: (formData: FormData) => Promise<void | unknown>, fields: Record<string, string>) {
    setPending(true);
    try {
      const formData = new FormData();
      for (const [key, value] of Object.entries(fields)) formData.set(key, value);
      await action(formData);
      return true;
    } catch (error) {
      if (!isNextRedirect(error)) {
        toast.error(error instanceof Error ? error.message : "Action failed.");
        return false;
      }
      throw error;
    } finally {
      setPending(false);
    }
  }

  if (!hasActions) return <span className="text-xs text-navy-900/50">—</span>;

  return (
    <div className="flex justify-end">
      <ConfirmActionDialog
        open={statusOpen}
        onOpenChange={setStatusOpen}
        title={isActive ? `Suspend ${organizationName}?` : `Activate ${organizationName}?`}
        description={
          isActive
            ? "Users in this organization will not be able to sign in until it is activated again."
            : "Users in this organization will be able to sign in again."
        }
        confirmLabel={isActive ? "Suspend" : "Activate"}
        pendingLabel={isActive ? "Suspending..." : "Activating..."}
        pending={pending}
        variant={isActive ? "destructive" : "default"}
        onConfirm={async () => {
          const ok = await run(setOrganizationStatusAction, {
            organizationId,
            isActive: isActive ? "false" : "true",
          });
          if (ok) setStatusOpen(false);
        }}
      />
      <ConfirmActionDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${organizationName}?`}
        description="This removes the organization record. Organizations with assets or users cannot be deleted."
        confirmLabel="Delete"
        pendingLabel="Deleting..."
        pending={pending}
        variant="destructive"
        onConfirm={async () => {
          const ok = await run(deleteOrganizationAction, { organizationId });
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
            aria-label="Organization actions"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {isActive ? (
            <DropdownMenuItem
              className="cursor-pointer"
              onSelect={() => {
                clearPickerCaches();
                void run(switchOrganizationAction, { organizationId });
              }}
            >
              <LogIn className="mr-2 h-4 w-4" />
              Open
            </DropdownMenuItem>
          ) : null}
          {canManage ? (
            <DropdownMenuItem
              className="cursor-pointer"
              onSelect={(event) => {
                event.preventDefault();
                setMenuOpen(false);
                setStatusOpen(true);
              }}
            >
              {isActive ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
              {isActive ? "Suspend" : "Activate"}
            </DropdownMenuItem>
          ) : null}
          {canDelete ? (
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
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
