import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PageResult } from "@/api/payout/types";

/** Page number that falls back to 1 whenever the filters (`resetKey`) change. */
export function usePageNumber(resetKey: string) {
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const page = state.key === resetKey ? state.page : 1;
  return [page, (next: number) => setState({ key: resetKey, page: next })] as const;
}

interface Props {
  result?: PageResult<unknown>;
  page: number;
  onChange: (page: number) => void;
}

export default function Pagination({ result, page, onChange }: Props) {
  if (!result || (page === 1 && !result.hasMore)) return null;
  const first = (page - 1) * result.limit + 1;
  const last = first + result.data.length - 1;
  const button = "p-1.5 border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer";

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 text-xs text-slate-500">
      <span>
        {result.data.length ? `Records ${first}–${last}` : "No records on this page"}
        {result.total > last ? ` of ${result.total}` : ""}
      </span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Previous page" className={button} disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="font-semibold text-slate-700">Page {page}</span>
        <button type="button" aria-label="Next page" className={button} disabled={!result.hasMore} onClick={() => onChange(page + 1)}>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
}
