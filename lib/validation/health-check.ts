import { z } from "zod";
import { HEALTH_CHECK_AREAS } from "@/constants/health-check";

const scoreField = z.coerce.number().int().min(1, "Score must be between 1 and 5.").max(5, "Score must be between 1 and 5.");

export const healthAssessmentSchema = z.object({
  ...Object.fromEntries(HEALTH_CHECK_AREAS.map((area) => [`score_${area.id}`, scoreField])),
  strengths: z.string().max(4000).optional().or(z.literal("")),
  weaknesses: z.string().max(4000).optional().or(z.literal("")),
  actions: z.string().max(4000).optional().or(z.literal("")),
  recommendationTitle: z.string().max(200).optional().or(z.literal("")),
  recommendationPriority: z.string().max(40).optional().or(z.literal("")),
  recommendationOwner: z.string().max(120).optional().or(z.literal("")),
});
