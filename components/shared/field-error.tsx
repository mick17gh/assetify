"use client";

import { useFieldError } from "@/components/shared/pending-form";

export function FieldError({ name }: { name: string }) {
  const error = useFieldError(name);
  if (!error) return null;
  return <p className="text-xs text-rose-600">{error}</p>;
}
