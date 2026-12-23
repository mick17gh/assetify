import type { ZodError } from "zod";

export type ActionResult =
  | { ok: true }
  | { ok: false; fieldErrors?: Record<string, string>; formError?: string };

export function zodFieldErrors(error: ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

export function failValidation(error: ZodError): ActionResult {
  return { ok: false, fieldErrors: zodFieldErrors(error), formError: "Please fix the highlighted fields." };
}

export function isActionFailure(value: unknown): value is Extract<ActionResult, { ok: false }> {
  return Boolean(value && typeof value === "object" && "ok" in value && (value as ActionResult).ok === false);
}
