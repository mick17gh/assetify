import { db } from "@/lib/db";
import { isSuperAdminRole } from "@/lib/roles";
import { orgDirectoryWhere } from "@/lib/scoping";
import type { AppSession } from "@/lib/session";

export async function loadOperatorShell(session: AppSession) {
  const [organizations, active] = await Promise.all([
    db.organization.findMany({
      where: {
        isActive: true,
        ...orgDirectoryWhere(session),
        ...(isSuperAdminRole(session.role) ? {} : { serviceProvider: { isActive: true } }),
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    session.organizationId
      ? db.organization.findUnique({
          where: { id: session.organizationId },
          select: { name: true },
        })
      : Promise.resolve(null),
  ]);

  return {
    organizations,
    activeOrganizationId: session.organizationId,
    activeOrganizationName: active?.name ?? null,
  };
}
