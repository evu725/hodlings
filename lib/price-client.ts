// Browser-side loader for /api/prices/<ticker>, shared by the practice screens.
// Each ticker's history is fetched once per page load.
import type { PricePoint } from "./prices";

const loaded = new Map<string, Promise<PricePoint[]>>();

export function loadPrices(ticker: string): Promise<PricePoint[]> {
  const key = ticker.toUpperCase();
  let promise = loaded.get(key);
  if (!promise) {
    promise = fetch(`/api/prices/${encodeURIComponent(key)}`).then(async response => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error?.message ?? "Price history is unavailable right now.");
      return data.points as PricePoint[];
    });
    promise.catch(() => loaded.delete(key)); // let a later attempt retry
    loaded.set(key, promise);
  }
  return promise;
}
