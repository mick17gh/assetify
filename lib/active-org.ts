import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const ACTIVE_ORG_COOKIE = "vortasset.active_org";

function secret() {
  return process.env.BETTER_AUTH_SECRET || process.env.AUTH_SECRET || "dev-active-org-secret";
}

function sign(organizationId: string) {
  return createHmac("sha256", secret()).update(organizationId).digest("hex");
}

export function encodeActiveOrgCookie(organizationId: string) {
  return `${organizationId}.${sign(organizationId)}`;
}

export function decodeActiveOrgCookie(value: string | undefined | null): string | null {
  if (!value) return null;
  const split = value.lastIndexOf(".");
  if (split <= 0) return null;
  const organizationId = value.slice(0, split);
  const signature = value.slice(split + 1);
  const expected = sign(organizationId);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return organizationId;
}

export async function readActiveOrgCookie(): Promise<string | null> {
  const jar = await cookies();
  return decodeActiveOrgCookie(jar.get(ACTIVE_ORG_COOKIE)?.value);
}

export async function writeActiveOrgCookie(organizationId: string | null) {
  const jar = await cookies();
  if (!organizationId) {
    jar.delete(ACTIVE_ORG_COOKIE);
    return;
  }
  jar.set(ACTIVE_ORG_COOKIE, encodeActiveOrgCookie(organizationId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}
