import { NextResponse } from "next/server";
import { APP_ROUTES, PERMISSION_KEYS } from "@/constants";
import { hasPermission } from "@/lib/permissions";
import { loadProviderAssetReport, providerReportCsv } from "@/lib/provider-reports";
import { isOperatorRole } from "@/lib/roles";
import { getOptionalSession } from "@/lib/session";

export async function GET(request: Request) {
  const session = await getOptionalSession();
  if (!session || !isOperatorRole(session.role) || !hasPermission(session.role, PERMISSION_KEYS.PROVIDER_REPORTS)) {
    return NextResponse.redirect(new URL(APP_ROUTES.SIGN_IN, request.url));
  }

  const url = new URL(request.url);
  const providerId = url.searchParams.get("providerId");
  const report = await loadProviderAssetReport(session, providerId);
  const csv = providerReportCsv(report.rows);

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="provider-asset-register.csv"',
    },
  });
}
