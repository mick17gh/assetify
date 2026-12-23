"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/shared/submit-button";
import { PendingForm, type FormAction } from "@/components/shared/pending-form";
import { FieldError } from "@/components/shared/field-error";
import { FormLegend, RequiredMark } from "@/components/shared/form-legend";
import type { ZodTypeAny } from "zod";
import type { FormSchemaName } from "@/lib/validation/form-schemas";

export function SetupCreateModal({
  title,
  triggerLabel,
  action,
  schema,
  schemaName,
  children,
}: {
  title: string;
  triggerLabel: string;
  action: FormAction;
  schema?: ZodTypeAny;
  schemaName?: FormSchemaName;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="cursor-pointer bg-navy-900 hover:bg-navy-950">
          <Plus className="mr-2 h-4 w-4" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <PendingForm
          action={action}
          schema={schema}
          schemaName={schemaName}
          onSuccess={() => setOpen(false)}
          successMessage="Saved."
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody className="space-y-3 pb-2">
            <FormLegend />
            {children}
          </DialogBody>
          <DialogFooter>
            <SubmitButton idleLabel="Save" pendingLabel="Saving..." className="w-full cursor-pointer sm:w-auto" />
          </DialogFooter>
        </PendingForm>
      </DialogContent>
    </Dialog>
  );
}

export function SetupTextField({
  name,
  label,
  type = "text",
  required,
  defaultValue,
  placeholder,
  minLength,
  maxLength,
  pattern,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={name}>
        {label}
        {required ? <RequiredMark /> : null}
      </Label>
      <Input
        id={name}
        name={name}
        type={type}
        required={required}
        aria-required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        minLength={minLength}
        maxLength={maxLength}
        pattern={pattern}
        className="min-w-0"
      />
      <FieldError name={name} />
    </div>
  );
}
