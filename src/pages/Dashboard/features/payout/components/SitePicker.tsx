import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { useInfiniteSites } from "@/api/payout/hooks";
import { describeSite } from "@/api/payout/geo";
import type { PayoutSite } from "@/api/payout/types";

interface Props {
  value: string;
  onChange: (siteId: string) => void;
  includeAll?: boolean;
  allLabel?: string;
  className?: string;
  showBoundary?: boolean;
}

/** All sites loaded so far, de-duplicated. Keeps loading until `selectedId` is found. */
export function useSiteOptions(selectedId?: string) {
  const query = useInfiniteSites();
  const sites: PayoutSite[] = Array.from(
    new Map((query.data?.pages.flatMap((page) => page.data) || []).map((site) => [site.id, site])).values(),
  );
  const selected = sites.find((site) => site.id === selectedId);
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = query;

  useEffect(() => {
    if (selectedId && !selected && hasNextPage && !isFetchingNextPage && !isError) {
      void fetchNextPage();
    }
  }, [selectedId, selected, hasNextPage, isFetchingNextPage, isError, fetchNextPage]);

  return { query, sites, selected };
}

export default function SitePicker({ value, onChange, includeAll = true, allLabel = "All Sites", className = "", showBoundary = false }: Props) {
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const { query: sitesQuery, sites, selected } = useSiteOptions(value);

  const handleScroll = () => {
    const element = listRef.current;
    if (!element || !sitesQuery.hasNextPage || sitesQuery.isFetchingNextPage) return;
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 40) {
      void sitesQuery.fetchNextPage();
    }
  };

  const selectedLabel = selected?.name || (sitesQuery.isFetching ? "Loading selected site…" : "Site not in list");
  const choose = (siteId: string) => { onChange(siteId); setOpen(false); };

  return <div className="relative min-w-0">
    <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(v => !v)} className={`flex w-full items-center justify-between gap-2 ${className}`}>
      <span className="truncate">{value ? selectedLabel : includeAll ? allLabel : "Select a site"}</span>
      <ChevronDown className="w-4 h-4 shrink-0" />
    </button>
    {open && <>
      <button type="button" aria-label="Close site options" className="fixed inset-0 z-30 cursor-default" onClick={() => setOpen(false)} />
      <div ref={listRef} role="listbox" onScroll={handleScroll} className="absolute z-40 mt-1 max-h-60 w-full min-w-[12rem] overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl text-slate-900">
        {includeAll && <button type="button" role="option" aria-selected={!value} onClick={() => choose("")} className={`block w-full px-3 py-2 text-left text-sm hover:bg-blue-50 ${!value ? "font-semibold text-blue-700" : ""}`}>{allLabel}</button>}
        {sites.map((site) => <button type="button" key={site.id} role="option" aria-selected={value === site.id} onClick={() => choose(site.id)} className={`block w-full px-3 py-2 text-left text-sm hover:bg-blue-50 ${value === site.id ? "font-semibold text-blue-700" : ""}`}>
          <span className="block truncate">{site.name}</span>{showBoundary && <span className="block text-xs text-slate-500">{describeSite(site)}</span>}
        </button>)}
        {sitesQuery.isLoading && <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500"><LoaderCircle className="h-3.5 w-3.5 animate-spin"/>Loading sites…</div>}
        {sitesQuery.isError && <button type="button" onClick={() => void (sitesQuery.data ? sitesQuery.fetchNextPage() : sitesQuery.refetch())} className="w-full px-3 py-2 text-left text-xs text-red-600">Couldn’t load sites. Retry.</button>}
        {sitesQuery.isFetchingNextPage && <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500"><LoaderCircle className="h-3.5 w-3.5 animate-spin"/>Loading more sites…</div>}
        {!sitesQuery.isLoading && !sitesQuery.isError && sites.length === 0 && <div className="px-3 py-2 text-xs text-slate-500">No sites yet</div>}
        {!sitesQuery.hasNextPage && sites.length > 0 && <div className="px-3 py-2 text-center text-[10px] text-slate-400">All sites loaded</div>}
      </div>
    </>}
  </div>;
}
