"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { clearActiveOrgOnLogoutAction } from "@/app/(auth)/actions";

export function ClearInvalidSession() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await clearActiveOrgOnLogoutAction();
      await authClient.signOut();
      if (!cancelled) router.refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return null;
}
