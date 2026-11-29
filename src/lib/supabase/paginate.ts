/**
 * Supabase's REST API returns at most 1,000 rows per request, silently.
 * Any query that can grow past that (customers, events, messages for a
 * busy salon) must either aggregate in SQL or page through with
 * `.range()`. This helper does the paging.
 *
 * Pure: no Supabase import, so it is unit-tested directly. The caller
 * builds the query for one page; it MUST include a stable `.order(...)`
 * (ideally ending in a unique column such as `id`), otherwise rows can be
 * skipped or repeated between pages.
 */

export const SUPABASE_MAX_ROWS = 1000;

export interface PageResult<T> {
  data: T[] | null;
  error: { message: string } | null;
}

/** Fetches every row by calling `fetchPage(from, to)` (inclusive range,
 * exactly what `.range(from, to)` takes) until a short page comes back.
 * `maxRows` is a safety valve against runaway loops. */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  options: { pageSize?: number; maxRows?: number } = {}
): Promise<T[]> {
  const pageSize = options.pageSize ?? SUPABASE_MAX_ROWS;
  const maxRows = options.maxRows ?? 200_000;
  const rows: T[] = [];

  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  return rows;
}

/** Splits a list into chunks — for `.in("id", ids)` filters, which put
 * every id in the request URL and fail for very long lists. */
export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Like fetchAllPages, but when the total is known up front (a `count:
 * "exact", head: true` query), fetches up to `concurrency` pages at once.
 * 130,000 rows = 130 pages: about 22 round trips instead of 130.
 * Pages are returned in order.
 */
export async function fetchAllPagesParallel<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  total: number,
  options: { pageSize?: number; concurrency?: number; maxRows?: number } = {}
): Promise<T[]> {
  const pageSize = options.pageSize ?? SUPABASE_MAX_ROWS;
  const concurrency = Math.max(1, options.concurrency ?? 6);
  const limit = Math.min(Math.max(0, total), options.maxRows ?? 200_000);
  const starts: number[] = [];
  for (let from = 0; from < limit; from += pageSize) starts.push(from);
  const pages: T[][] = new Array(starts.length);
  let next = 0;
  async function worker() {
    while (next < starts.length) {
      const index = next++;
      const from = starts[index];
      const { data, error } = await fetchPage(from, from + pageSize - 1);
      if (error) throw new Error(error.message);
      pages[index] = data ?? [];
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, starts.length) }, worker));
  return pages.flat();
}
