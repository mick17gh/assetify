"use server";

import { writeActiveOrgCookie } from "@/lib/active-org";

export async function clearActiveOrgOnLogoutAction() {
  await writeActiveOrgCookie(null);
}
