import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { APP_ROUTES, HIDE_LANDING_PAGE } from "@/constants";
import { SignInForm } from "@/components/auth/sign-in-form";
import { ClearInvalidSession } from "@/components/auth/clear-invalid-session";
import { SearchParams } from "@/lib/filters/query";
import { getOptionalSession } from "@/lib/session";
import { landingRouteForRole } from "@/lib/roles";

export default async function SignInPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const appSession = await getOptionalSession();
  if (appSession) {
    redirect(landingRouteForRole(appSession.role));
  }

  const authSession = await auth.api.getSession({ headers: await headers() });
  const params = await searchParams;
  const redirectToValue = params.redirectTo;
  const redirectTo = typeof redirectToValue === "string" ? redirectToValue : APP_ROUTES.DASHBOARD;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-navy-50 p-4">
      {authSession?.user ? <ClearInvalidSession /> : null}
      <SignInForm redirectTo={redirectTo} />
      {HIDE_LANDING_PAGE ? null : (
        <Link href={APP_ROUTES.HOME} className="text-sm text-navy-700 underline">
          Back to VortAsset
        </Link>
      )}
    </div>
  );
}
