"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { MovementHistoryItem, StatusHistoryItem } from "@/lib/qr/asset-scan-profile";

export function AssetScanHistories({
  movements,
  statusHistory,
}: {
  movements: MovementHistoryItem[];
  statusHistory: StatusHistoryItem[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-xl border border-navy-200 bg-white shadow-sm">
      <CollapsibleTrigger className="flex min-h-11 w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-sm font-medium text-navy-950">
        History
        <ChevronDown className={`h-4 w-4 text-navy-900/60 transition-transform ${open ? "rotate-180" : ""}`} />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t border-navy-100 px-4 pb-4">
        <Tabs defaultValue="movements" className="w-full pt-3">
          <TabsList className="mb-3 grid h-auto w-full grid-cols-2 rounded-lg bg-navy-50 p-1">
            <TabsTrigger value="movements" className="min-h-11 cursor-pointer">
              Movements
            </TabsTrigger>
            <TabsTrigger value="status" className="min-h-11 cursor-pointer">
              Status
            </TabsTrigger>
          </TabsList>

          <TabsContent value="movements">
            <Card className="gap-0 border-navy-200 py-0 shadow-none">
              <CardContent className="space-y-3 p-3">
                {movements.length === 0 ? (
                  <p className="text-sm text-navy-900/70">No movement records yet.</p>
                ) : (
                  movements.map((item) => (
                    <div key={item.id} className="rounded-lg border border-navy-100 bg-white p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-navy-950">{item.movementType}</p>
                        <p className="text-xs text-navy-900/60">{item.date}</p>
                      </div>
                      <p className="mt-1 text-navy-900/75">
                        {item.from} → {item.to}
                      </p>
                      {item.note ? <p className="mt-1 text-xs text-navy-900/60">{item.note}</p> : null}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="status">
            <Card className="gap-0 border-navy-200 py-0 shadow-none">
              <CardContent className="space-y-3 p-3">
                {statusHistory.length === 0 ? (
                  <p className="text-sm text-navy-900/70">No status changes recorded yet.</p>
                ) : (
                  statusHistory.map((item) => (
                    <div key={item.id} className="rounded-lg border border-navy-100 bg-white p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-navy-950">
                          {item.from} → {item.to}
                        </p>
                        <p className="text-xs text-navy-900/60">{item.date}</p>
                      </div>
                      {item.note ? <p className="mt-1 text-xs text-navy-900/60">{item.note}</p> : null}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </CollapsibleContent>
    </Collapsible>
  );
}
