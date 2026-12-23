import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoading } from "@/components/shared/page-loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableToolbar } from "@/components/shared/table-toolbar";
import { TablePagination } from "@/components/shared/table-pagination";
import { APP_ROUTES, ENUM_LABELS, PERMISSION_KEYS } from "@/constants";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { loadProviderAssetReport } from "@/lib/provider-reports";
import { isOperatorRole, isSuperAdminRole } from "@/lib/roles";
import { getRequiredSession } from "@/lib/session";
import { getOptionalQuery, SearchParams } from "@/lib/filters/query";
import { resolvePagePaginationFromParams } from "@/lib/pagination/page";

async function ProviderReportsContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await getRequiredSession();
  if (!isOperatorRole(session.role) || !hasPermission(session.role, PERMISSION_KEYS.PROVIDER_REPORTS)) {
    redirect(APP_ROUTES.DASHBOARD);
  }

  const params = await searchParams;
  const providerId = getOptionalQuery(params, "providerId");
  const q = getOptionalQuery(params, "q");
  const { page, pageSize, skip, take } = resolvePagePaginationFromParams(params);
  const report = await loadProviderAssetReport(session, providerId, { skip, take, q });
  const providers = isSuperAdminRole(session.role)
    ? await db.serviceProvider.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } })
    : [];

  const exportHref = providerId
    ? `/api/provider/reports/export?providerId=${encodeURIComponent(providerId)}`
    : "/api/provider/reports/export";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Provider reports"
        description="Asset register and totals across the organizations you are allowed to see. Tenant reports stay on Reports after you switch into one organization."
      />
      {isSuperAdminRole(session.role) ? (
        <Card className="border-navy-200 shadow-sm">
          <CardContent className="flex flex-wrap gap-2 pt-6">
            <Button asChild variant={!providerId ? "default" : "outline"} className="cursor-pointer">
              <Link href={APP_ROUTES.PROVIDER_REPORTS}>All providers</Link>
            </Button>
            {providers.map((provider) => (
              <Button
                key={provider.id}
                asChild
                variant={providerId === provider.id ? "default" : "outline"}
                className="cursor-pointer"
              >
                <Link href={`${APP_ROUTES.PROVIDER_REPORTS}?providerId=${encodeURIComponent(provider.id)}`}>
                  {provider.name}
                </Link>
              </Button>
            ))}
          </CardContent>
        </Card>
      ) : null}
      <div className="grid gap-3 md:grid-cols-3">
        <Card className="border-navy-200 shadow-sm">
          <CardContent className="pt-6">
            <p className="text-xs uppercase tracking-wide text-navy-900/60">Assets in scope</p>
            <p className="mt-1 text-2xl font-semibold text-navy-950">{report.total}</p>
          </CardContent>
        </Card>
        <Card className="border-navy-200 shadow-sm">
          <CardContent className="pt-6">
            <p className="mb-2 text-xs uppercase tracking-wide text-navy-900/60">Status totals</p>
            <div className="flex flex-wrap gap-2">
              {report.statusTotals.map((row) => (
                <Badge key={row.key} className="bg-navy-50 text-navy-900">
                  {ENUM_LABELS.assetStatus?.[row.key] ?? row.key}: {row.count}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card className="border-navy-200 shadow-sm">
          <CardContent className="pt-6">
            <p className="mb-2 text-xs uppercase tracking-wide text-navy-900/60">Condition totals</p>
            <div className="flex flex-wrap gap-2">
              {report.conditionTotals.map((row) => (
                <Badge key={row.key} className="bg-navy-50 text-navy-900">
                  {ENUM_LABELS.assetCondition?.[row.key] ?? row.key}: {row.count}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
      <Card className="border-navy-200 shadow-sm">
        <CardContent className="pt-6">
          <h3 className="mb-3 text-sm font-semibold text-navy-950">By organization</h3>
          <div className="flex flex-wrap gap-2">
            {report.organizationTotals.map((row) => (
              <Badge key={row.organizationId} className="bg-navy-50 text-navy-900">
                {row.name}: {row.count}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card className="border-navy-200 shadow-sm">
        <CardContent className="pt-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-navy-950">Asset register</h3>
            <Button asChild variant="outline" className="cursor-pointer border-navy-200">
              <a href={exportHref}>Export CSV</a>
            </Button>
          </div>
          <TableToolbar searchPlaceholder="Search organization, AIN, asset, or branch" />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead>AIN</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Condition</TableHead>
                <TableHead>Branch</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-navy-900/60">
                    No assets found.
                  </TableCell>
                </TableRow>
              ) : (
                report.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.organizationName}</TableCell>
                    <TableCell>{row.ain}</TableCell>
                    <TableCell>{row.name}</TableCell>
                    <TableCell>{ENUM_LABELS.assetStatus?.[row.status] ?? row.status}</TableCell>
                    <TableCell>{ENUM_LABELS.assetCondition?.[row.condition] ?? row.condition}</TableCell>
                    <TableCell>{row.branch}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <TablePagination currentPage={page} totalItems={report.registerTotal} pageSize={pageSize} />
        </CardContent>
      </Card>
    </div>
  );
}

export default function ProviderReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PageLoading rows={6} />}>
      <ProviderReportsContent searchParams={searchParams} />
    </Suspense>
  );
}
