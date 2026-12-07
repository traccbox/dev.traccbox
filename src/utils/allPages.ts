/** Reads every page of a list endpoint, so an export holds all matching rows and not just the first page. */
export async function allPages<T>(
  fetchPage: (page: number) => Promise<{ data?: T[]; meta?: { total_pages?: number } }>,
  { maxPages = 50 }: { maxPages?: number } = {},
): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const res = await fetchPage(page);
    const data = res.data ?? [];
    rows.push(...data);
    const totalPages = res.meta?.total_pages;
    if (data.length === 0 || (totalPages !== undefined && page >= totalPages)) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}
