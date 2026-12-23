import { PageHeader } from "@/components/shared/page-header";
import { PendingAcknowledgements } from "@/components/acknowledgements/pending-acknowledgements";
import { TableToolbar } from "@/components/shared/table-toolbar";
import { TablePagination } from "@/components/shared/table-pagination";
import { Card, CardContent } from "@/components/ui/card";
import { ACKNOWLEDGEMENT_STATUS } from "@/constants";
import { db } from "@/lib/db";
import { getRequiredSession } from "@/lib/session";
import { requireOrganizationId } from "@/lib/scoping";
import { getOptionalQuery, SearchParams } from "@/lib/filters/query";
import { resolvePagePaginationFromParams } from "@/lib/pagination/page";
import { Prisma } from "@/lib/generated/prisma/client";

export default async function AcknowledgementsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await getRequiredSession();
  const params = await searchParams;
  const q = getOptionalQuery(params, "q");
  const { page, pageSize, skip, take } = resolvePagePaginationFromParams(params);
  const where: Prisma.AssignmentAcknowledgementWhereInput = {
    userId: session.userId,
    status: ACKNOWLEDGEMENT_STATUS.PENDING,
    asset: {
      organizationId: requireOrganizationId(session),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { ain: { contains: q, mode: "insensitive" } },
              { serialNumber: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
  };
  const [rows, totalCount] = await Promise.all([
    db.assignmentAcknowledgement.findMany({
      where,
      include: {
        asset: { select: { id: true, ain: true, name: true, serialNumber: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    db.assignmentAcknowledgement.count({ where }),
  ]);

  return (
    <div>
      <PageHeader
        title="Custody acknowledgements"
        description="Accept deferred staff assignments so custody stays auditable."
      />
      <Card className="border-navy-200 shadow-sm">
        <CardContent className="pt-6">
          <TableToolbar searchPlaceholder="Search asset, AIN, or serial" />
          <PendingAcknowledgements
            rows={rows.map((row) => ({
              id: row.id,
              createdAt: row.createdAt.toLocaleString(),
              asset: row.asset,
            }))}
          />
          <TablePagination currentPage={page} totalItems={totalCount} pageSize={pageSize} />
        </CardContent>
      </Card>
    </div>
  );
}
