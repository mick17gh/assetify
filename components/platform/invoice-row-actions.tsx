"use client";

import { useState } from "react";
import { Ban, Check, MoreHorizontal, Send } from "lucide-react";
import { toast } from "sonner";
import { issueInvoiceAction, markInvoicePaidAction, voidInvoiceAction } from "@/app/(platform)/platform/billing-actions";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function InvoiceRowActions({
  invoiceId,
  invoiceNumber,
  status,
}: {
  invoiceId: string;
  invoiceNumber: string;
  status: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [action, setAction] = useState<"issue" | "paid" | "void" | null>(null);

  async function run(kind: "issue" | "paid" | "void") {
    setPending(true);
    try {
      const formData = new FormData();
      formData.set("invoiceId", invoiceId);
      if (kind === "issue") await issueInvoiceAction(formData);
      if (kind === "paid") await markInvoicePaidAction(formData);
      if (kind === "void") await voidInvoiceAction(formData);
      setAction(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed.");
    } finally {
      setPending(false);
    }
  }

  const canIssue = status === "DRAFT";
  const canPay = status === "ISSUED";
  const canVoid = status === "DRAFT" || status === "ISSUED";
  if (!canIssue && !canPay && !canVoid) return <span className="text-navy-900/40">—</span>;

  return (
    <div className="flex justify-end">
      <ConfirmActionDialog
        open={action != null}
        onOpenChange={(open) => {
          if (!open) setAction(null);
        }}
        title={
          action === "issue"
            ? `Issue ${invoiceNumber}?`
            : action === "paid"
              ? `Mark ${invoiceNumber} paid?`
              : `Void ${invoiceNumber}?`
        }
        description={
          action === "issue"
            ? "Issued invoices become visible to the customer and keep the amounts from the live catalog at issue time."
            : action === "paid"
              ? "This records a manual payment against the invoice."
              : "Voided invoices stay in history and are no longer payable."
        }
        confirmLabel={action === "issue" ? "Issue" : action === "paid" ? "Mark paid" : "Void"}
        pendingLabel="Saving..."
        pending={pending}
        variant={action === "void" ? "destructive" : "default"}
        onConfirm={() => {
          if (action) return run(action);
        }}
      />
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" className="h-8 w-8 cursor-pointer border-navy-200" aria-label="Invoice actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canIssue ? (
            <DropdownMenuItem
              className="cursor-pointer"
              onSelect={(event) => {
                event.preventDefault();
                setMenuOpen(false);
                setAction("issue");
              }}
            >
              <Send className="mr-2 h-4 w-4" />
              Issue
            </DropdownMenuItem>
          ) : null}
          {canPay ? (
            <DropdownMenuItem
              className="cursor-pointer"
              onSelect={(event) => {
                event.preventDefault();
                setMenuOpen(false);
                setAction("paid");
              }}
            >
              <Check className="mr-2 h-4 w-4" />
              Mark paid
            </DropdownMenuItem>
          ) : null}
          {canVoid ? (
            <DropdownMenuItem
              className="cursor-pointer"
              onSelect={(event) => {
                event.preventDefault();
                setMenuOpen(false);
                setAction("void");
              }}
            >
              <Ban className="mr-2 h-4 w-4" />
              Void
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
