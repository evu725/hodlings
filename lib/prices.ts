// Real daily closing prices from Tiingo (free key: TIINGO_API_KEY), used by practice mode
// to replay what actually happened to a stock. Server-only: the key never reaches the browser.

export type PricePoint = { date: string; close: number; adj: number }; // date: YYYY-MM-DD
export class PriceError extends Error {
  constructor(public code: "NOT_CONFIGURED" | "UNKNOWN_TICKER" | "UNAVAILABLE", public status: number) { super(code); }
}

/** Tiingo writes share classes with a dash: BRK.B -> BRK-B. Returns null for tickers it can't have. */
export function tiingoSymbol(ticker: string): string | null {
  const t = ticker.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9]{0,5}(\.[A-Z])?$/.test(t)) return null; // foreign listings like MC.FR aren't covered
  return t.replace(".", "-");
}

export function parseTiingo(rows: unknown): PricePoint[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map(row => {
      const r = row as { date?: unknown; close?: unknown; adjClose?: unknown };
      const date = typeof r.date === "string" ? r.date.slice(0, 10) : "";
      const close = Number(r.close), adj = Number(r.adjClose ?? r.close);
      return { date, close, adj };
    })
    .filter(p => /^\d{4}-\d{2}-\d{2}$/.test(p.date) && p.close > 0 && p.adj > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

const cache = new Map<string, { at: number; points: PricePoint[] }>();
const TTL_MS = 12 * 60 * 60 * 1000;
const MAX_CACHE = 500;

/** About a year of daily closes, oldest first. Cached for 12 hours per ticker. */
export async function dailyPrices(ticker: string, fetcher: typeof fetch = fetch, now = new Date()): Promise<PricePoint[]> {
  const key = process.env.TIINGO_API_KEY;
  if (!key) throw new PriceError("NOT_CONFIGURED", 503);
  const symbol = tiingoSymbol(ticker);
  if (!symbol) throw new PriceError("UNKNOWN_TICKER", 404);
  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.points;

  const start = new Date(now.getTime() - 400 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const url = new URL(`https://api.tiingo.com/tiingo/daily/${encodeURIComponent(symbol)}/prices`);
  url.search = new URLSearchParams({ startDate: start }).toString();
  let response: Response;
  try {
    response = await fetcher(url, { headers: { Authorization: `Token ${key}`, "Content-Type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  } catch { throw new PriceError("UNAVAILABLE", 502); }
  if (response.status === 404) throw new PriceError("UNKNOWN_TICKER", 404);
  if (!response.ok) throw new PriceError("UNAVAILABLE", 502);
  const points = parseTiingo(await response.json());
  if (!points.length) throw new PriceError("UNKNOWN_TICKER", 404);

  cache.delete(symbol);
  cache.set(symbol, { at: Date.now(), points });
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
  return points;
}
