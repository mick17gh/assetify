"use client";

import { createContext, useCallback, useContext, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import type { ZodTypeAny } from "zod";
import { isActionFailure, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { formDataToRecord } from "@/lib/form-data";
import { FORM_SCHEMAS, type FormSchemaName } from "@/lib/validation/form-schemas";
import { isStaleClientError, notifyUpdateAvailable } from "@/lib/update-available";

const PendingFormContext = createContext(false);
const FormValidityContext = createContext(true);
const FormErrorsContext = createContext<Record<string, string>>({});

export function usePendingForm() {
  return useContext(PendingFormContext);
}

export function useFormValidity() {
  return useContext(FormValidityContext);
}

export function useFieldError(name: string) {
  return useContext(FormErrorsContext)[name];
}

/** Notify nearest form to re-check HTML validity after controlled field updates. */
export function notifyFormValidity(target: EventTarget | null) {
  const el = target instanceof Element ? target : null;
  const form = el?.closest("form");
  form?.dispatchEvent(new Event("input", { bubbles: true }));
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim()) {
    if (!error.message.includes("Server Components") && !error.message.startsWith("NEXT_")) {
      return error.message;
    }
  }
  return "Something went wrong. Please try again.";
}

function shouldRethrow(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const digest = "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
  return digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND");
}

function collectHtmlErrors(form: HTMLFormElement) {
  const fieldErrors: Record<string, string> = {};
  const fields = form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
    "input, select, textarea",
  );
  for (const field of fields) {
    if (!field.name || field.disabled) continue;
    if (!field.checkValidity() && !fieldErrors[field.name]) {
      fieldErrors[field.name] = field.validationMessage || "This field is invalid.";
    }
  }
  return fieldErrors;
}

export type FormAction = (formData: FormData) => Promise<void | ActionResult>;

export function PendingForm({
  action,
  onSuccess,
  className,
  successMessage = "Saved.",
  children,
  requireValid = true,
  schema,
  schemaName,
  onValidated,
}: {
  action: FormAction;
  onSuccess?: () => void;
  className?: string;
  successMessage?: string | false;
  children: React.ReactNode;
  requireValid?: boolean;
  schema?: ZodTypeAny;
  schemaName?: FormSchemaName;
  /** Return false to stop submit after client validation succeeds (used by confirm steps). */
  onValidated?: (formData: FormData) => boolean | void;
}) {
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const applyErrors = useCallback((errors: Record<string, string>) => {
    setFieldErrors(errors);
    const first = Object.keys(errors)[0];
    if (!first || !formRef.current) return;
    const field = formRef.current.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]`);
    field?.focus();
  }, []);

  return (
    <PendingFormContext.Provider value={isPending}>
      <FormValidityContext.Provider value={true}>
        <FormErrorsContext.Provider value={fieldErrors}>
          <form
            ref={formRef}
            className={className}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const formData = new FormData(form);
              if (requireValid) {
                const errors = collectHtmlErrors(form);
                if (Object.keys(errors).length) {
                  applyErrors(errors);
                  return;
                }
              }
              const resolvedSchema = schema ?? (schemaName ? FORM_SCHEMAS[schemaName] : undefined);
              if (resolvedSchema) {
                const parsed = resolvedSchema.safeParse(formDataToRecord(formData));
                if (!parsed.success) {
                  applyErrors(zodFieldErrors(parsed.error));
                  return;
                }
              }
              setFieldErrors({});
              if (onValidated && onValidated(formData) === false) {
                return;
              }
              startTransition(async () => {
                try {
                  const result = await action(formData);
                  if (isActionFailure(result)) {
                    applyErrors(result.fieldErrors ?? {});
                    if (result.formError) toast.error(result.formError);
                    else if (!result.fieldErrors || Object.keys(result.fieldErrors).length === 0) {
                      toast.error("Please fix the highlighted fields.");
                    }
                    return;
                  }
                  if (successMessage) toast.success(successMessage);
                  onSuccess?.();
                } catch (error) {
                  if (shouldRethrow(error)) throw error;
                  if (isStaleClientError(error)) {
                    notifyUpdateAvailable("This page is out of date after a deploy. Refresh, then try again.");
                    return;
                  }
                  toast.error(getErrorMessage(error));
                }
              });
            }}
          >
            {children}
          </form>
        </FormErrorsContext.Provider>
      </FormValidityContext.Provider>
    </PendingFormContext.Provider>
  );
}
