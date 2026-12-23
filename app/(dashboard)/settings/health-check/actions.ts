"use server";

import { revalidatePath } from "next/cache";
import { APP_ROUTES, PERMISSION_KEYS } from "@/constants";
import { HEALTH_CHECK_AREAS } from "@/constants/health-check";
import { failValidation, type ActionResult } from "@/lib/action-result";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { scoreHealthAssessment } from "@/lib/health-score";
import { assertPermission } from "@/lib/permissions";
import { requireOrganizationId } from "@/lib/scoping";
import { getRequiredSession } from "@/lib/session";
import { formDataToRecord } from "@/lib/form-data";
import { healthAssessmentSchema } from "@/lib/validation/health-check";

export async function createHealthAssessmentAction(formData: FormData): Promise<void | ActionResult> {
  const session = await getRequiredSession();
  assertPermission(session.role, PERMISSION_KEYS.POLICY_MANAGE);
  const organizationId = requireOrganizationId(session);
  const parsed = healthAssessmentSchema.safeParse(formDataToRecord(formData));
  if (!parsed.success) return failValidation(parsed.error);

  const scores: Record<string, number> = {};
  for (const area of HEALTH_CHECK_AREAS) {
    scores[area.id] = Number(parsed.data[`score_${area.id}` as keyof typeof parsed.data]);
  }

  const { overall, maturityLevel } = scoreHealthAssessment(scores);
  const strengths = parsed.data.strengths?.trim() || null;
  const weaknesses = parsed.data.weaknesses?.trim() || null;
  const actions = parsed.data.actions?.trim() || null;
  const recommendationTitle = parsed.data.recommendationTitle?.trim() ?? "";

  const latest = await db.healthAssessment.findFirst({
    where: { organizationId },
    orderBy: { version: "desc" },
    select: { version: true },
  });

  const assessment = await db.healthAssessment.create({
    data: {
      organizationId,
      version: (latest?.version ?? 0) + 1,
      scores,
      overall,
      maturityLevel,
      strengths,
      weaknesses,
      actions,
      createdById: session.userId,
      recommendations: recommendationTitle
        ? {
            create: [
              {
                title: recommendationTitle,
                priority: parsed.data.recommendationPriority?.trim() || "Medium",
                ownerName: parsed.data.recommendationOwner?.trim() || null,
                status: "OPEN",
              },
            ],
          }
        : undefined,
    },
  });

  await writeAuditLog({
    actorUserId: session.userId,
    organizationId,
    action: "health-assessment.create",
    entityType: "HealthAssessment",
    entityId: assessment.id,
    metadata: { overall, maturityLevel },
  });

  revalidatePath(APP_ROUTES.SETTINGS_HEALTH_CHECK);
  revalidatePath(APP_ROUTES.REPORTS);
}
