"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { APP_ROUTES } from "@/constants";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormLegend, RequiredMark } from "@/components/shared/form-legend";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { zodFieldErrors } from "@/lib/action-result";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  return (
    <Card className="w-full max-w-md border-navy-200">
      <CardHeader>
        <CardTitle>Reset password</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            const parsed = resetPasswordSchema.safeParse({ password });
            if (!parsed.success) {
              setFieldErrors(zodFieldErrors(parsed.error));
              setError(null);
              return;
            }
            setFieldErrors({});
            setPending(true);
            setError(null);
            const result = await authClient.resetPassword({
              newPassword: password,
              token,
            });
            setPending(false);
            if (result.error) {
              setError(result.error.message ?? "Unable to reset password.");
              return;
            }
            router.push(APP_ROUTES.SIGN_IN);
          }}
        >
          <div className="space-y-2">
            <FormLegend />
            <Label htmlFor="password">
              New password
              <RequiredMark />
            </Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              aria-required
              minLength={8}
            />
            {fieldErrors.password ? <p className="text-xs text-rose-600">{fieldErrors.password}</p> : null}
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <Button className="w-full cursor-pointer" disabled={pending || !token} type="submit">
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {pending ? "Resetting..." : "Reset password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
