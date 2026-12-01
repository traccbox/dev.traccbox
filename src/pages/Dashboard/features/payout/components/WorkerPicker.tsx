import React, { useState } from "react";
import { ChevronDown, LoaderCircle, Search } from "lucide-react";
import { useInfiniteWorkers } from "@/api/payout/hooks";
import type { DailyWorker } from "@/api/payout/types";

interface Props {
  value: DailyWorker | null;
  onChange: (worker: DailyWorker | null) => void;
  allLabel?: string;
  className?: string;
}

/** Searchable worker list backed by the paginated workers endpoint. */
export default function WorkerPicker({ value, onChange, allLabel, className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const query = useInfiniteWorkers(open ? search.trim() : "");
  const workers: DailyWorker[] = query.data?.pages.flatMap((page) => page.data) || [];

  const choose = (worker: DailyWorker | null) => {
    onChange(worker);
    setOpen(false);
    setSearch("");
  };

  return <div className="relative min-w-0">
    <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(v => !v)} className={`flex w-full items-center justify-between gap-2 ${className}`}>
      <span className="truncate">{value ? value.name || value.id : allLabel || "Select a worker"}</span>
      <ChevronDown className="w-4 h-4 shrink-0" />
    </button>
    {open && <>
      <button type="button" aria-label="Close worker options" className="fixed inset-0 z-30 cursor-default" onClick={() => setOpen(false)} />
      <div className="absolute z-40 mt-1 w-full min-w-[14rem] rounded-xl border border-slate-200 bg-white shadow-xl text-slate-900">
        <div className="relative border-b border-slate-100 p-2">
          <Search className="w-3.5 h-3.5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search workers…" aria-label="Search workers" className="w-full rounded-lg border bg-slate-50 py-1.5 pl-7 pr-2 text-xs outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <div role="listbox" className="max-h-60 overflow-y-auto py-1">
          {allLabel && <button type="button" role="option" aria-selected={!value} onClick={() => choose(null)} className="block w-full px-3 py-2 text-left text-sm hover:bg-blue-50">{allLabel}</button>}
          {workers.map((worker) => <button type="button" key={worker.id} role="option" aria-selected={value?.id === worker.id} onClick={() => choose(worker)} className={`block w-full px-3 py-2 text-left text-sm hover:bg-blue-50 ${value?.id === worker.id ? "font-semibold text-blue-700" : ""}`}>
            <span className="block truncate">{worker.name || worker.id}</span>
            <span className="block truncate text-xs text-slate-500">{[worker.role, worker.staff_id || worker.id].filter(Boolean).join(" · ")}</span>
          </button>)}
          {query.isLoading && <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Loading workers…</div>}
          {query.isError && <button type="button" onClick={() => void query.refetch()} className="w-full px-3 py-2 text-left text-xs text-red-600">Couldn’t load workers. Retry.</button>}
          {!query.isLoading && !query.isError && workers.length === 0 && <div className="px-3 py-2 text-xs text-slate-500">No workers found</div>}
          {query.hasNextPage && <button type="button" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} className="w-full px-3 py-2 text-center text-xs font-semibold text-blue-600">{query.isFetchingNextPage ? "Loading…" : "Load more"}</button>}
        </div>
      </div>
    </>}
  </div>;
}
