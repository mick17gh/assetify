import { cache } from "react";
import { db } from "@/lib/db";
import type { OrganizationSettings } from "@/lib/organization-settings";

export const getPlatformSettings = cache(async (): Promise<OrganizationSettings> => {
  const row = await db.platformSetting.findUnique({ where: { id: "global" } });
  return (row?.settings as OrganizationSettings | null) ?? {};
});
