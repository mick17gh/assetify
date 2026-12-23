import { describe, expect, it } from "vitest";
import { USER_ROLES } from "@/constants/auth";
import { getProviderAssetScopeWhere, orgDirectoryWhere } from "@/lib/scoping";
import type { AppSession } from "@/lib/session";

function session(partial: Partial<AppSession> & Pick<AppSession, "role">): AppSession {
  return {
    userId: "user_1",
    branchId: null,
    organizationId: null,
    homeOrganizationId: null,
    serviceProviderId: null,
    assignedOrganizationIds: [],
    email: "user@example.com",
    ...partial,
  };
}

describe("orgDirectoryWhere", () => {
  it("lets Super Admin see every organization", () => {
    expect(orgDirectoryWhere(session({ role: USER_ROLES.SUPER_ADMIN }))).toEqual({});
  });

  it("limits Platform Admin to their provider", () => {
    expect(
      orgDirectoryWhere(session({ role: USER_ROLES.PLATFORM_ADMIN, serviceProviderId: "sp_a" })),
    ).toEqual({ serviceProviderId: "sp_a" });
  });

  it("fails closed when a Platform Admin has no provider", () => {
    expect(orgDirectoryWhere(session({ role: USER_ROLES.PLATFORM_ADMIN }))).toEqual({ id: "__none__" });
  });

  it("limits Platform Staff to assigned organizations", () => {
    expect(
      orgDirectoryWhere(
        session({
          role: USER_ROLES.PLATFORM_STAFF,
          serviceProviderId: "sp_a",
          assignedOrganizationIds: ["org_a"],
        }),
      ),
    ).toEqual({ serviceProviderId: "sp_a", id: { in: ["org_a"] } });
  });

  it("fails closed when Platform Staff has no assignments", () => {
    expect(
      orgDirectoryWhere(session({ role: USER_ROLES.PLATFORM_STAFF, serviceProviderId: "sp_a" })),
    ).toEqual({ id: "__none__" });
  });

  it("fails closed for tenant roles", () => {
    expect(orgDirectoryWhere(session({ role: USER_ROLES.ADMIN, organizationId: "org_a" }))).toEqual({
      id: "__none__",
    });
  });
});

describe("getProviderAssetScopeWhere", () => {
  it("never returns an unscoped query for provider-bound roles without a provider", () => {
    expect(getProviderAssetScopeWhere(session({ role: USER_ROLES.PLATFORM_ADMIN }))).toEqual({ id: "__none__" });
    expect(getProviderAssetScopeWhere(session({ role: USER_ROLES.PLATFORM_STAFF }))).toEqual({ id: "__none__" });
  });

  it("limits Platform Staff reports to assigned orgs in their provider", () => {
    expect(
      getProviderAssetScopeWhere(
        session({
          role: USER_ROLES.PLATFORM_STAFF,
          serviceProviderId: "sp_a",
          assignedOrganizationIds: ["org_a"],
        }),
      ),
    ).toEqual({
      organizationId: { in: ["org_a"] },
      organization: { serviceProviderId: "sp_a" },
    });
  });
});
