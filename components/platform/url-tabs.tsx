"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getQueryNavigationTarget } from "@/lib/filters/query";
import { clearPaginationParams } from "@/lib/pagination/page";

export function UrlTabs({
  activeTab,
  defaultTab,
  tabs,
}: {
  activeTab: string;
  defaultTab: string;
  tabs: Array<{ value: string; label: string }>;
}) {
  const router = useRouter();
  const params = useSearchParams();

  function setTab(value: string) {
    const target = getQueryNavigationTarget(params, (next) => {
      clearPaginationParams(next);
      next.delete("q");
      if (value === defaultTab) next.delete("tab");
      else next.set("tab", value);
    });
    if (!target) return;
    router.replace(target);
  }

  return (
    <Tabs value={activeTab} onValueChange={setTab} className="w-full">
      <TabsList className="mb-4 h-auto rounded-lg bg-navy-50">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
