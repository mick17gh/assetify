"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { switchOrganizationAction, clearOrganizationAction } from "@/app/(platform)/organizations/actions";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { clearPickerCaches } from "@/lib/lookups/picker-cache";
import { cn } from "@/lib/utils";

const MAX_VISIBLE = 150;

export function OrgSwitcher({
  organizations,
  activeOrganizationId,
  activeOrganizationName,
}: {
  organizations: Array<{ id: string; name: string }>;
  activeOrganizationId: string | null;
  activeOrganizationName: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matched = needle
      ? organizations.filter((org) => org.name.toLowerCase().includes(needle))
      : organizations;
    const capped = matched.slice(0, MAX_VISIBLE);
    if (activeOrganizationId && !capped.some((org) => org.id === activeOrganizationId)) {
      const selected = organizations.find((org) => org.id === activeOrganizationId);
      if (selected) return [selected, ...capped];
    }
    return capped;
  }, [organizations, query, activeOrganizationId]);

  function switchTo(organizationId: string) {
    if (organizationId === activeOrganizationId) {
      setOpen(false);
      return;
    }
    setOpen(false);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("organizationId", organizationId);
      clearPickerCaches();
      await switchOrganizationAction(formData);
    });
  }

  const triggerLabel = activeOrganizationName ?? "Select organization";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label="Switch organization"
            disabled={pending || organizations.length === 0}
            className="h-9 w-full min-w-[220px] cursor-pointer justify-between border-navy-200 bg-white px-3 font-normal sm:w-[280px]"
          >
            <span className={cn("truncate text-left", !activeOrganizationName && "text-navy-900/55")}>
              {pending ? "Switching..." : triggerLabel}
            </span>
            {pending ? (
              <Loader2 className="ml-2 h-4 w-4 shrink-0 animate-spin opacity-60" />
            ) : (
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="end">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Search organizations..."
              value={query}
              onValueChange={setQuery}
            />
            <CommandList>
              <CommandEmpty>No organizations found.</CommandEmpty>
              <CommandGroup>
                {visible.map((org) => (
                  <CommandItem
                    key={org.id}
                    value={`${org.id} ${org.name}`}
                    onSelect={() => switchTo(org.id)}
                    className="cursor-pointer"
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4",
                        activeOrganizationId === org.id ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <span className="truncate">{org.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
            {organizations.length > MAX_VISIBLE && !query.trim() ? (
              <p className="border-t border-navy-100 px-3 py-1.5 text-[11px] text-navy-900/55">
                Showing {MAX_VISIBLE} of {organizations.length}. Type to narrow.
              </p>
            ) : null}
          </Command>
        </PopoverContent>
      </Popover>
      {activeOrganizationId ? (
        <form
          action={async () => {
            clearPickerCaches();
            await clearOrganizationAction();
          }}
        >
          <Button type="submit" size="sm" variant="outline" className="cursor-pointer border-navy-200">
            Directory
          </Button>
        </form>
      ) : null}
    </div>
  );
}
