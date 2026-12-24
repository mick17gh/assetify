import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoading } from "@/components/shared/page-loading";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableToolbar } from "@/components/shared/table-toolbar";
import { TablePagination } from "@/components/shared/table-pagination";
import { APP_ROUTES, ENUM_LABELS } from "@/constants";
import { db } from "@/lib/db";
import { isSuperAdminRole } from "@/lib/roles";
import { getRequiredSession } from "@/lib/session";
import { CreateOperatorForm } from "@/components/platform/create-operator-form";
import { EnrollServiceProviderForm } from "@/components/platform/enroll-service-provider-form";
import { EnrollDirectOrganizationForm } from "@/components/platform/enroll-direct-organization-form";
import { PlatformFeatureDefaultsForm } from "@/components/platform/platform-feature-defaults-form";
import { ServiceProviderRowActions } from "@/components/platform/service-provider-row-actions";
import { OperatorRowActions } from "@/components/platform/operator-row-actions";
import { PriceCatalogForm } from "@/components/platform/price-catalog-form";
import { PricePackageForm } from "@/components/platform/price-package-form";
import { BillingAccountActions } from "@/components/platform/billing-account-actions";
import { InvoiceRowActions } from "@/components/platform/invoice-row-actions";
import { InvoiceTable } from "@/components/billing/invoice-table";
import { UrlTabs } from "@/components/platform/url-tabs";
import { USER_ROLES } from "@/constants";
import { getPlatformSettings } from "@/lib/platform-settings";
import { isQrLocationScanningEnabledFromSettings } from "@/lib/organization-settings";
import { getOptionalQuery, SearchParams } from "@/lib/filters/query";
import { resolvePagePaginationFromParams } from "@/lib/pagination/page";
import { Prisma } from "@/lib/generated/prisma/client";
import { describeAuditAction, formatAuditEntityType } from "@/lib/audit-labels";
import { getPriceCatalog } from "@/lib/billing/catalog";
import { quoteAccounts } from "@/lib/billing/load";
import { formatMoney, toMoney } from "@/lib/billing/money";
import { ensurePriceCatalog, ensureDirectHostProvider } from "@/lib/billing/catalog";
import { backfillBillingAccounts } from "@/lib/billing/accounts";

type PlatformTab = "providers" | "operators" | "audit" | "defaults" | "pricing" | "billing" | "invoices";

function resolveTab(value: string | undefined): PlatformTab {
  if (
    value === "operators" ||
    value === "audit" ||
    value === "defaults" ||
    value === "pricing" ||
    value === "billing" ||
    value === "invoices"
  ) {
    return value;
  }
  return "providers";
}

async function PlatformContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await getRequiredSession();
  if (!isSuperAdminRole(session.role)) redirect(APP_ROUTES.ORGANIZATIONS);

  await ensurePriceCatalog();
  await ensureDirectHostProvider();
  await backfillBillingAccounts();

  const params = await searchParams;
  const q = getOptionalQuery(params, "q");
  const activeTab = resolveTab(getOptionalQuery(params, "tab"));
  const { page, pageSize, skip, take } = resolvePagePaginationFromParams(params);

  const [activeProviders, platformSettings, catalog] = await Promise.all([
    db.serviceProvider.findMany({
      where: { isActive: true, isDirectHost: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    getPlatformSettings(),
    getPriceCatalog(),
  ]);
  const qrLocationScanning = isQrLocationScanningEnabledFromSettings(platformSettings);

  let providers: Array<{
    id: string;
    name: string;
    isActive: boolean;
    isDirectHost: boolean;
    _count: { organizations: number; users: number };
  }> = [];
  let operators: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
    serviceProvider: { name: string } | null;
  }> = [];
  let audits: Array<{
    id: string;
    createdAt: Date;
    action: string;
    entityType: string;
    entityId: string | null;
    actor: { name: string; email: string } | null;
  }> = [];
  let accounts: Array<{
    id: string;
    customerType: string;
    cycle: "MONTHLY" | "ANNUAL";
    status: string;
    serviceProviderId: string | null;
    organizationId: string | null;
    packageId: string | null;
    customMonthlyFee: unknown;
    overrideFirstOrgMonthly: unknown;
    overrideExtraOrgMonthly: unknown;
    serviceProvider: { name: string } | null;
    organization: { name: string } | null;
  }> = [];
  let invoices: Array<{
    id: string;
    number: string;
    kind: string;
    status: string;
    total: unknown;
    currency: string;
    customerName?: string | null;
    createdAt: Date;
    issuedAt: Date | null;
    lines: Array<{ description: string }>;
    billingAccount: {
      serviceProvider: { name: string } | null;
      organization: { name: string } | null;
    };
  }> = [];
  let totalCount = 0;

  if (activeTab === "providers") {
    const where: Prisma.ServiceProviderWhereInput = q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { contactEmail: { contains: q, mode: "insensitive" } },
            { primaryContactName: { contains: q, mode: "insensitive" } },
          ],
        }
      : {};
    const [rows, count] = await Promise.all([
      db.serviceProvider.findMany({
        where,
        orderBy: { name: "asc" },
        skip,
        take,
        include: {
          _count: {
            select: {
              organizations: true,
              users: { where: { role: USER_ROLES.PLATFORM_ADMIN } },
            },
          },
        },
      }),
      db.serviceProvider.count({ where }),
    ]);
    providers = rows;
    totalCount = count;
  } else if (activeTab === "operators") {
    const where: Prisma.UserWhereInput = {
      role: { in: [USER_ROLES.SUPER_ADMIN, USER_ROLES.PLATFORM_ADMIN, USER_ROLES.PLATFORM_STAFF] },
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { serviceProvider: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    };
    const [rows, count] = await Promise.all([
      db.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        include: { serviceProvider: { select: { name: true } } },
      }),
      db.user.count({ where }),
    ]);
    operators = rows;
    totalCount = count;
  } else if (activeTab === "audit") {
    const where: Prisma.AuditLogWhereInput = q
      ? {
          OR: [
            { action: { contains: q, mode: "insensitive" } },
            { entityType: { contains: q, mode: "insensitive" } },
            { entityId: { contains: q, mode: "insensitive" } },
            { actor: { name: { contains: q, mode: "insensitive" } } },
            { actor: { email: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {};
    const [rows, count] = await Promise.all([
      db.auditLog.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take,
        include: { actor: { select: { name: true, email: true } } },
      }),
      db.auditLog.count({ where }),
    ]);
    audits = rows;
    totalCount = count;
  } else if (activeTab === "billing") {
    const where: Prisma.BillingAccountWhereInput = q
      ? {
          OR: [
            { serviceProvider: { name: { contains: q, mode: "insensitive" } } },
            { organization: { name: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {};
    const [rows, count] = await Promise.all([
      db.billingAccount.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        include: {
          serviceProvider: { select: { name: true } },
          organization: { select: { name: true } },
        },
      }),
      db.billingAccount.count({ where }),
    ]);
    accounts = rows;
    totalCount = count;
  } else if (activeTab === "invoices") {
    const where: Prisma.InvoiceWhereInput = q
      ? {
          OR: [
            { number: { contains: q, mode: "insensitive" } },
            { billingAccount: { serviceProvider: { name: { contains: q, mode: "insensitive" } } } },
            { billingAccount: { organization: { name: { contains: q, mode: "insensitive" } } } },
          ],
        }
      : {};
    const [rows, count] = await Promise.all([
      db.invoice.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        include: {
          lines: { select: { description: true } },
          billingAccount: {
            select: {
              serviceProvider: { select: { name: true } },
              organization: { select: { name: true } },
            },
          },
        },
      }),
      db.invoice.count({ where }),
    ]);
    invoices = rows.map((invoice) => ({
      ...invoice,
      customerName: invoice.billingAccount.organization?.name ?? invoice.billingAccount.serviceProvider?.name ?? null,
    }));
    totalCount = count;
  }

  const quotes = activeTab === "billing" ? await quoteAccounts(accounts) : new Map();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Platform console"
        description="Enroll service providers and direct organizations, manage pricing, billing, operators, and platform controls."
        action={
          <>
            <EnrollServiceProviderForm />
            <EnrollDirectOrganizationForm />
            <CreateOperatorForm providers={activeProviders} />
            <PlatformFeatureDefaultsForm qrLocationScanning={qrLocationScanning} />
          </>
        }
      />
      <UrlTabs
        activeTab={activeTab}
        defaultTab="providers"
        tabs={[
          { value: "providers", label: "Providers" },
          { value: "operators", label: "Operators" },
          { value: "pricing", label: "Pricing" },
          { value: "billing", label: "Billing" },
          { value: "invoices", label: "Invoices" },
          { value: "audit", label: "Audit" },
          { value: "defaults", label: "Defaults" },
        ]}
      />
      {activeTab === "defaults" ? (
        <Card className="border-navy-200 shadow-sm">
          <CardContent className="space-y-3 pt-6">
            <h3 className="text-sm font-semibold text-navy-950">Global feature defaults</h3>
            <p className="text-sm text-navy-900/70">
              These values apply when a new organization is enrolled. Tenant settings can still override them later.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-navy-950">QR location scanning</span>
              <Badge className={qrLocationScanning ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-600"}>
                {qrLocationScanning ? "Enabled" : "Disabled"}
              </Badge>
            </div>
            <PlatformFeatureDefaultsForm qrLocationScanning={qrLocationScanning} />
          </CardContent>
        </Card>
      ) : null}
      {activeTab === "pricing" ? (
        <div className="space-y-4">
          <Card className="border-navy-200 shadow-sm">
            <CardContent className="space-y-4 pt-6">
              <div>
                <h3 className="text-sm font-semibold text-navy-950">Price catalog</h3>
                <p className="text-sm text-navy-900/70">
                  Super Admin can change every fee, discount, and onboarding charge. New invoices use the live catalog.
                </p>
              </div>
              <PriceCatalogForm
                currency={catalog.rates.currency}
                annualDiscountPercent={catalog.rates.annualDiscountPercent}
                providerFirstOrgMonthly={catalog.rates.providerFirstOrgMonthly}
                providerExtraOrgMonthly={catalog.rates.providerExtraOrgMonthly}
                providerFirstOnboarding={catalog.rates.providerFirstOnboarding}
                providerExtraOrgOnboarding={catalog.rates.providerExtraOrgOnboarding}
                directOnboarding={catalog.rates.directOnboarding}
              />
            </CardContent>
          </Card>
          <Card className="border-navy-200 shadow-sm">
            <CardContent className="space-y-4 pt-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-navy-950">Direct organization packages</h3>
                  <p className="text-sm text-navy-900/70">Asset bands and monthly fees. Packages never hide product features.</p>
                </div>
                <PricePackageForm />
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Package</TableHead>
                    <TableHead>Assets</TableHead>
                    <TableHead>Monthly fee</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {catalog.packages.map((pack) => (
                    <TableRow key={pack.id}>
                      <TableCell className="font-medium text-navy-950">
                        {pack.name}
                        {pack.isCustom ? <span className="ml-2 text-xs text-navy-900/60">Custom</span> : null}
                      </TableCell>
                      <TableCell>
                        {pack.minAssets}
                        {pack.maxAssets == null ? "+" : `–${pack.maxAssets}`}
                      </TableCell>
                      <TableCell>{pack.isCustom ? "Custom" : formatMoney(pack.monthlyFee, catalog.rates.currency)}</TableCell>
                      <TableCell>
                        <Badge className={pack.isActive ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-600"}>
                          {pack.isActive ? "Active" : "Disabled"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <PricePackageForm pack={pack} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      ) : null}
      {activeTab === "providers" || activeTab === "operators" || activeTab === "audit" || activeTab === "billing" || activeTab === "invoices" ? (
        <Card className="border-navy-200 shadow-sm">
          <CardContent className="pt-6">
            <TableToolbar
              searchPlaceholder={
                activeTab === "providers"
                  ? "Search provider or contact"
                  : activeTab === "operators"
                    ? "Search name, email, or provider"
                    : activeTab === "billing"
                      ? "Search provider or organization"
                      : activeTab === "invoices"
                        ? "Search invoice, provider, or organization"
                        : "Search action, actor, or entity"
              }
            />
            {activeTab === "providers" ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Provider</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Organizations</TableHead>
                    <TableHead>Admins</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {providers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-navy-900/60">
                        No service providers found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    providers.map((provider) => (
                      <TableRow key={provider.id}>
                        <TableCell className="font-medium text-navy-950">
                          {provider.name}
                          {provider.isDirectHost ? (
                            <Badge className="ml-2 bg-navy-100 text-navy-800">Direct host</Badge>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge className={provider.isActive ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-600"}>
                            {provider.isActive ? "Active" : "Suspended"}
                          </Badge>
                        </TableCell>
                        <TableCell>{provider._count.organizations}</TableCell>
                        <TableCell>{provider._count.users}</TableCell>
                        <TableCell className="text-right">
                          {provider.isDirectHost ? (
                            <span className="text-xs text-navy-900/50">Protected</span>
                          ) : (
                            <ServiceProviderRowActions
                              serviceProviderId={provider.id}
                              serviceProviderName={provider.name}
                              isActive={provider.isActive}
                            />
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            ) : null}
            {activeTab === "operators" ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Service provider</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {operators.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-navy-900/60">
                        No operators found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    operators.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell>{user.name}</TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>{ENUM_LABELS.userRole[user.role] ?? user.role}</TableCell>
                        <TableCell>{user.serviceProvider?.name ?? "—"}</TableCell>
                        <TableCell>
                          <Badge className={user.isActive ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-600"}>
                            {user.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <OperatorRowActions
                            userId={user.id}
                            operatorName={user.name || user.email}
                            isActive={user.isActive}
                            isSelf={user.id === session.userId}
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            ) : null}
            {activeTab === "audit" ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Entity</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {audits.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-8 text-center text-navy-900/60">
                        No audit entries found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    audits.map((row) => {
                      const labels = describeAuditAction(row.action, row.entityType);
                      return (
                        <TableRow key={row.id}>
                          <TableCell>{row.createdAt.toLocaleString()}</TableCell>
                          <TableCell>{row.actor?.name ?? "System"}</TableCell>
                          <TableCell>{labels.action}</TableCell>
                          <TableCell>
                            {formatAuditEntityType(row.entityType)}
                            {row.entityId ? ` ${row.entityId}` : ""}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            ) : null}
            {activeTab === "billing" ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Usage</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Cycle</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-navy-900/60">
                        No billing accounts found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    accounts.map((account) => {
                      const quote = quotes.get(account.id);
                      const name = account.serviceProvider?.name ?? account.organization?.name ?? "Account";
                      return (
                        <TableRow key={account.id}>
                          <TableCell className="font-medium text-navy-950">{name}</TableCell>
                          <TableCell>{account.customerType === "PROVIDER" ? "Provider" : "Direct"}</TableCell>
                          <TableCell>
                            {quote ? `${quote.usageCount} ${account.customerType === "PROVIDER" ? "orgs" : "assets"}` : "—"}
                            {quote?.upgradeDue ? (
                              <Badge className="ml-2 bg-amber-100 text-amber-800">Upgrade due</Badge>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            {quote
                              ? quote.customerType === "DIRECT" && !quote.packageName
                                ? "No matching package"
                                : formatMoney(quote.periodAmount, quote.currency)
                              : "—"}
                          </TableCell>
                          <TableCell>{account.cycle}</TableCell>
                          <TableCell>
                            <Badge className={account.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-600"}>
                              {account.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <BillingAccountActions
                              account={{
                                id: account.id,
                                name,
                                customerType: account.customerType,
                                cycle: account.cycle,
                                status: account.status,
                                customMonthlyFee: account.customMonthlyFee == null ? null : toMoney(account.customMonthlyFee),
                                overrideFirstOrgMonthly:
                                  account.overrideFirstOrgMonthly == null ? null : toMoney(account.overrideFirstOrgMonthly),
                                overrideExtraOrgMonthly:
                                  account.overrideExtraOrgMonthly == null ? null : toMoney(account.overrideExtraOrgMonthly),
                              }}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            ) : null}
            {activeTab === "invoices" ? (
              <InvoiceTable
                invoices={invoices}
                currency={catalog.rates.currency}
                showCustomer
                actions={(invoice) => (
                  <InvoiceRowActions invoiceId={invoice.id} invoiceNumber={invoice.number} status={invoice.status} />
                )}
              />
            ) : null}
            <TablePagination currentPage={page} totalItems={totalCount} pageSize={pageSize} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export default function PlatformPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<PageLoading rows={6} />}>
      <PlatformContent searchParams={searchParams} />
    </Suspense>
  );
}
