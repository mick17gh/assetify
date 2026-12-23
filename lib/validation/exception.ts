import { z } from "zod";
import { EXCEPTION_TYPE } from "@/constants";
import { entityId, enumFromConst, optionalEntityId } from "./helpers";

export const reportExceptionSchema = z.object({
  assetId: optionalEntityId,
  type: enumFromConst(EXCEPTION_TYPE),
  description: z.string().trim().min(3, "Describe the exception.").max(2000),
  dueDate: z.string().optional().or(z.literal("")),
});

export const transitionExceptionSchema = z.object({
  exceptionId: entityId,
  toStatus: z.string().min(1),
  note: z.string().max(2000).optional().or(z.literal("")),
});
