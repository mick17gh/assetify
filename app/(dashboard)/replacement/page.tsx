import Link from "next/link";
import { acknowledgeDisposalAction, recomputeReplacementAction } from "@/app/(dashboard)/replacement/actions";
import { ReplacementOverview } from "@/components/replacement/replacement-overview";
import { RecommendationStateFilter } from "@/components/shared/recommendation-state-filter";
import { SubmitButton } from "@/components/shared/submit-button";
import { PendingForm } from "@/components/shared/pending-form";
import { PageHeader } from "@/components/shared/page-header";
import { db } from "@/lib/db";
import { ASSET_STATUS, RECOMMENDATION_STATE } from "@/constants";
import { getRequiredSession } from "@/lib/session";
import { getAssetScopeWhere } from "@/lib/scoping";
import { getOptionalQuery, SearchParams } from "@/lib/filters/query";
import { resolvePagePaginationFromParams } from "@/lib/pagination/page";
import { TableToolbar } from "@/components/shared/table-toolbar";
import { TablePagination } from "@/components/shared/table-pagination";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Prisma } from "@/lib/generated/prisma/client";

export default async function ReplacementPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await getRequiredSession();
  const params = await searchParams;
  const q = getOptionalQuery(params, "q");
  const state = getOptionalQuery(params, "state");
  const { page, pageSize, skip, take } = resolvePagePaginationFromParams(params);
  const stateQuery =
    state && Object.values(RECOMMENDATION_STATE).includes(state.toUpperCase() as (typeof RECOMMENDATION_STATE)[keyof typeof RECOMMENDATION_STATE])
      ? state.toUpperCase()
      : undefined;

  const activeAssetScope: Prisma.AssetWhereInput = {
    ...getAssetScopeWhere(session),
    isActive: true,
    status: { notIn: [ASSET_STATUS.DISPOSED, ASSET_STATUS.DONATED, ASSET_STATUS.SOLD] },
  };

  const whereBase: Prisma.ReplacementEvaluationWhereInput = {
    asset: {
      ...activeAssetScope,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { ain: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    ...(stateQuery ? { state: stateQuery as Prisma.ReplacementEvaluationWhereInput["state"] } : {}),
  };

  const [healthy, approaching, overdue, rows, totalCount] = await Promise.all([
    db.replacementEvaluation.count({ where: { ...whereBase, state: RECOMMENDATION_STATE.HEALTHY } }),
    db.replacementEvaluation.count({ where: { ...whereBase, state: RECOMMENDATION_STATE.APPROACHING } }),
    db.replacementEvaluation.count({ where: { ...whereBase, state: RECOMMENDATION_STATE.OVERDUE } }),
    db.replacementEvaluation.findMany({
      where: whereBase,
      select: {
        id: true,
        assetId: true,
        state: true,
        recommendedReplaceDate: true,
        estimatedReplacementCost: true,
        asset: { select: { name: true } },
      },
      orderBy: { recommendedReplaceDate: "asc" },
      skip,
      take,
    }),
    db.replacementEvaluation.count({ where: whereBase }),
  ]);

  return (
    <div>
      <PageHeader
        title="Replacement Planning"
        description="Policy-driven replacement timelines, indicators, and disposal recommendations."
        action={
          <PendingForm action={recomputeReplacementAction} successMessage="Replacement evaluations recomputed.">
            <SubmitButton idleLabel="Recompute" pendingLabel="Recomputing..." className="cursor-pointer bg-navy-900 hover:bg-navy-950" />
          </PendingForm>
        }
      />
      <ReplacementOverview
        healthy={healthy}
        approaching={approaching}
        overdue={overdue}
      />
      <Card className="mt-4 border-navy-200 shadow-sm">
        <CardContent className="pt-6">
          <TableToolbar searchPlaceholder="Search by asset name or AIN" />
          <div className="mb-4 w-full sm:flex sm:justify-end">
            <RecommendationStateFilter />
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Replace Date</TableHead>
                <TableHead>Estimated Cost</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <Link href={`/assets/${row.assetId}`} prefetch className="font-medium text-navy-900 hover:underline">
                      {row.asset.name}
                    </Link>
                  </TableCell>
                  <TableCell>{row.state}</TableCell>
                  <TableCell>{row.recommendedReplaceDate.toLocaleDateString()}</TableCell>
                  <TableCell>{Number(row.estimatedReplacementCost).toLocaleString()}</TableCell>
                  <TableCell className="text-right">
                    {row.state === RECOMMENDATION_STATE.OVERDUE ? (
                      <PendingForm action={acknowledgeDisposalAction} schemaName="acknowledgeDisposal" successMessage="Disposal acknowledged.">
                        <input type="hidden" name="assetId" value={row.assetId} />
                        <SubmitButton
                          idleLabel="Acknowledge disposal"
                          pendingLabel="Acknowledging..."
                          className="h-7 cursor-pointer border-navy-200 bg-white px-2.5 text-xs text-navy-800 shadow-none hover:bg-navy-50"
                        />
                      </PendingForm>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination currentPage={page} totalItems={totalCount} pageSize={pageSize} />
        </CardContent>
      </Card>
    </div>
  );
}
