"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormLegend, RequiredMark } from "@/components/shared/form-legend";
import { forgotPasswordSchema } from "@/lib/validation/auth";
import { zodFieldErrors } from "@/lib/action-result";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  return (
    <Card className="w-full max-w-md border-navy-200">
      <CardHeader>
        <CardTitle>Forgot password</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            const parsed = forgotPasswordSchema.safeParse({ email });
            if (!parsed.success) {
              setFieldErrors(zodFieldErrors(parsed.error));
              setError(null);
              return;
            }
            setFieldErrors({});
            setPending(true);
            setError(null);
            const result = await authClient.requestPasswordReset({
              email,
              redirectTo: `${window.location.origin}/reset-password`,
            });
            setPending(false);
            if (result.error) {
              setError(result.error.message ?? "Unable to send reset email.");
              return;
            }
            setDone(true);
          }}
        >
          <div className="space-y-2">
            <FormLegend />
            <Label htmlFor="email">
              Email
              <RequiredMark />
            </Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              aria-required
            />
            {fieldErrors.email ? <p className="text-xs text-rose-600">{fieldErrors.email}</p> : null}
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          {done ? <p className="text-sm text-emerald-700">Reset link sent. Check inbox.</p> : null}
          <Button className="w-full cursor-pointer" disabled={pending} type="submit">
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {pending ? "Sending..." : "Send reset link"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
