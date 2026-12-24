import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageLoading } from "@/components/shared/page-loading";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableToolbar } from "@/components/shared/table-toolbar";
import { TablePagination } from "@/components/shared/table-pagination";
import { db } from "@/lib/db";
import { getRequiredSession } from "@/lib/session";
import { isOperatorRole, isPlatformAdminRole, isPlatformStaffRole, isSuperAdminRole } from "@/lib/roles";
import { redirect } from "next/navigation";
import { APP_ROUTES, USER_ROLES } from "@/constants";
import { EnrollOrganizationForm } from "@/components/platform/enroll-organization-form";
import { EnrollDirectOrganizationForm } from "@/components/platform/enroll-direct-organization-form";
import { CreatePlatformStaffForm } from "@/components/platform/create-platform-staff-form";
import { AssignStaffOrgsForm } from "@/components/platform/assign-staff-orgs-form";
import { OrganizationRowActions } from "@/components/platform/organization-row-actions";
import { UrlTabs } from "@/components/platform/url-tabs";
import { orgDirectoryWhere } from "@/lib/scoping";
import { hasPermission } from "@/lib/permissions";
import { PERMISSION_KEYS } from "@/constants";
import { getOptionalQuery, SearchParams } from "@/lib/filters/query";
import { resolvePagePaginationFromParams } from "@/lib/pagination/page";
import { Prisma } from "@/lib/generated/prisma/client";

type OrgTab = "organizations" | "staff";

function resolveTab(value: string | undefined, allowStaff: boolean): OrgTab {
  if (allowStaff && value === "staff") return "staff";
  return "organizations";
}

async function OrganizationsContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await getRequiredSession();
  if (!isOperatorRole(session.role)) redirect(APP_ROUTES.DASHBOARD);

  const isSuperAdmin = isSuperAdminRole(session.role);
  const isPlatformAdmin = isPlatformAdminRole(session.role);
  const canManage = hasPermission(session.role, PERMISSION_KEYS.ORG_MANAGE);
  const params = await searchParams;
  const q = getOptionalQuery(params, "q");
  const activeTab = resolveTab(getOptionalQuery(params, "tab"), isPlatformAdmin);
  const { page, pageSize, skip, take } = resolvePagePaginationFromParams(params);

  const assignableOrgs =
    isPlatformAdmin && session.serviceProviderId
      ? await db.organization.findMany({
          where: { serviceProviderId: session.serviceProviderId, isActive: true },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        })
      : [];

  let organizations: Array<{
    id: string;
    name: string;
    isActive: boolean;
    serviceProvider: { name: string };
    _count: { assets: number; users: number; branches: number };
  }> = [];
  let staff: Array<{
    id: string;
    name: string;
    email: string;
    isActive: boolean;
    orgAssignments: Array<{ organizationId: string; organization: { name: string } }>;
  }> = [];
  let totalCount = 0;

  if (activeTab === "organizations") {
    const where: Prisma.OrganizationWhereInput = {
      AND: [
        orgDirectoryWhere(session),
        ...(q
          ? [
              {
                OR: [
                  { name: { contains: q, mode: "insensitive" as const } },
                  { serviceProvider: { name: { contains: q, mode: "insensitive" as const } } },
                  { contactEmail: { contains: q, mode: "insensitive" as const } },
                  { primaryContactName: { contains: q, mode: "insensitive" as const } },
                ],
              },
            ]
          : []),
      ],
    };
    const [rows, count] = await Promise.all([
      db.organization.findMany({
        where,
        orderBy: { name: "asc" },
        skip,
        take,
        include: {
          serviceProvider: { select: { name: true } },
          _count: { select: { assets: true, users: true, branches: true } },
        },
      }),
      db.organization.count({ where }),
    ]);
    organizations = rows;
    totalCount = count;
  } else {
    const where: Prisma.UserWhereInput = {
      role: USER_ROLES.PLATFORM_STAFF,
      serviceProviderId: session.serviceProviderId ?? "__none__",
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { orgAssignments: { some: { organization: { name: { contains: q, mode: "insensitive" } } } } },
            ],
          }
        : {}),
    };
    const [rows, count] = await Promise.all([
      db.user.findMany({
        where,
        orderBy: { name: "asc" },
        skip,
        take,
        include: {
          orgAssignments: {
            select: { organizationId: true, organization: { select: { name: true } } },
            orderBy: { organization: { name: "asc" } },
          },
        },
      }),
      db.user.count({ where }),
    ]);
    staff = rows;
    totalCount = count;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Organizations"
        description={
          isSuperAdmin
            ? "Global directory of client organizations across every service provider."
            : isPlatformStaffRole(session.role)
              ? "Open an assigned client organization to manage its assets."
              : "Enroll client organizations for your service provider, then switch in to manage their assets."
        }
        action={
          isPlatformAdmin ? (
            <>
              <EnrollOrganizationForm />
              <CreatePlatformStaffForm />
            </>
          ) : isSuperAdmin ? (
            <EnrollDirectOrganizationForm />
          ) : null
        }
      />
      {isPlatformAdmin ? (
        <UrlTabs
          activeTab={activeTab}
          defaultTab="organizations"
          tabs={[
            { value: "organizations", label: "Organizations" },
            { value: "staff", label: "Platform Staff" },
          ]}
        />
      ) : null}
      <Card className="border-navy-200 shadow-sm">
        <CardContent className="pt-6">
          <TableToolbar
            searchPlaceholder={
              activeTab === "staff" ? "Search staff name, email, or organization" : "Search organization or provider"
            }
          />
          {activeTab === "organizations" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Organization</TableHead>
                  {isSuperAdmin ? <TableHead>Service provider</TableHead> : null}
                  <TableHead>Status</TableHead>
                  <TableHead>Branches</TableHead>
                  <TableHead>Users</TableHead>
                  <TableHead>Assets</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {organizations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={isSuperAdmin ? 7 : 6} className="py-8 text-center text-navy-900/60">
                      No organizations found.
                    </TableCell>
                  </TableRow>
                ) : (
                  organizations.map((org) => (
                    <TableRow key={org.id}>
                      <TableCell className="font-medium text-navy-950">{org.name}</TableCell>
                      {isSuperAdmin ? <TableCell>{org.serviceProvider.name}</TableCell> : null}
                      <TableCell>
                        <Badge className={org.isActive ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-600"}>
                          {org.isActive ? "Active" : "Suspended"}
                        </Badge>
                      </TableCell>
                      <TableCell>{org._count.branches}</TableCell>
                      <TableCell>{org._count.users}</TableCell>
                      <TableCell>{org._count.assets}</TableCell>
                      <TableCell className="text-right">
                        <OrganizationRowActions
                          organizationId={org.id}
                          organizationName={org.name}
                          isActive={org.isActive}
                          canDelete={isSuperAdmin}
                          canManage={canManage}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Assigned organizations</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {staff.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-navy-900/60">
                      No Platform Staff found. Create an account, then assign one or more client organizations.
                    </TableCell>
                  </TableRow>
                ) : (
                  staff.map((member) => (
                    <TableRow key={member.id}>
                      <TableCell className="font-medium text-navy-950">{member.name}</TableCell>
                      <TableCell>{member.email}</TableCell>
                      <TableCell>
                        <Badge className={member.isActive ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-600"}>
                          {member.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {member.orgAssignments.length
                          ? member.orgAssignments.map((row) => row.organization.name).join(", ")
                          : "None"}
                      </TableCell>
                      <TableCell className="text-right">
                        <AssignStaffOrgsForm
                          userId={member.id}
                          staffName={member.name}
                          organizations={assignableOrgs}
                          assignedIds={member.orgAssignments.map((row) => row.organizationId)}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
          <TablePagination currentPage={page} totalItems={totalCount} pageSize={pageSize} />
        </CardContent>
      </Card>
    </div>
  );
}

export default function OrganizationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<PageLoading rows={6} />}>
      <OrganizationsContent searchParams={searchParams} />
    </Suspense>
  );
}
