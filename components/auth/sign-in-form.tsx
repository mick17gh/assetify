"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { APP_ROUTES } from "@/constants";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormLegend, RequiredMark } from "@/components/shared/form-legend";
import { signInSchema } from "@/lib/validation/auth";
import { zodFieldErrors } from "@/lib/action-result";

export function SignInForm({ redirectTo }: { redirectTo: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-6">
      <BrandWordmark />
      <Card className="w-full border-navy-200">
        <CardHeader className="text-center">
          <CardTitle>Sign in</CardTitle>
        </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            const parsed = signInSchema.safeParse({ email, password });
            if (!parsed.success) {
              setFieldErrors(zodFieldErrors(parsed.error));
              setError(null);
              return;
            }
            setFieldErrors({});
            setPending(true);
            setError(null);
            const result = await authClient.signIn.email({
              email: parsed.data.email,
              password: parsed.data.password,
              callbackURL: redirectTo,
            });
            setPending(false);
            if (result.error) {
              setError(result.error.message ?? "Unable to sign in.");
              return;
            }
            const session = await authClient.getSession();
            const role = String((session.data?.user as { role?: string } | undefined)?.role ?? "");
            const dest =
              redirectTo === APP_ROUTES.DASHBOARD
                ? role === "SUPER_ADMIN"
                  ? APP_ROUTES.PLATFORM
                  : role === "PLATFORM_ADMIN" || role === "PLATFORM_STAFF"
                    ? APP_ROUTES.ORGANIZATIONS
                    : APP_ROUTES.DASHBOARD
                : redirectTo;
            router.push(dest);
            router.refresh();
          }}
        >
          <FormLegend />
          <div className="space-y-2">
            <Label htmlFor="email">
              Email
              <RequiredMark />
            </Label>
            <Input
              id="email"
              name="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              aria-required
            />
            {fieldErrors.email ? <p className="text-xs text-rose-600">{fieldErrors.email}</p> : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">
              Password
              <RequiredMark />
            </Label>
            <Input
              id="password"
              name="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              aria-required
            />
            {fieldErrors.password ? <p className="text-xs text-rose-600">{fieldErrors.password}</p> : null}
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <Button className="w-full cursor-pointer" disabled={pending} type="submit">
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {pending ? "Signing in..." : "Sign in"}
          </Button>
          <Link className="block text-sm text-navy-700 underline" href={APP_ROUTES.FORGOT_PASSWORD}>
            Forgot password?
          </Link>
        </form>
      </CardContent>
    </Card>
    </div>
  );
}
