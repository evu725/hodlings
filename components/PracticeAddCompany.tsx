"use client";

import { useState } from "react";
import { toFrontendMatch } from "@/lib/frontend-adapter";
import type { Practice } from "@/lib/practice";
import type { MatchResponse as FrontendMatch } from "@/lib/types.frontend";
import PracticeBuy from "./PracticeBuy";

const POPULAR = ["Apple", "Amazon", "Nike", "Costco", "Uber", "Starbucks"];

// "Add another company" on the practice page: search a brand (same matching as the homepage,
// so "Instagram" finds Meta) and practice-buy it without leaving the page.
export default function PracticeAddCompany({ owned, onBought }: { owned: string[]; onBought: (game: Practice) => void }) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<FrontendMatch | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function search(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    setQuery(value); setBusy(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/match", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: value }), signal: AbortSignal.timeout(25_000) });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Search failed. Please try again.");
      setResult(toFrontendMatch(data));
    } catch (e) {
      setError(e instanceof Error && e.name !== "TimeoutError" ? e.message : "Search took too long. Please try again.");
    } finally { setBusy(false); }
  }

  const companies = result?.available.filter(a => a.tradeable) ?? [];
  return <section aria-labelledby="add-company" className="space-y-4 border-t border-rule pt-6">
    <h2 id="add-company" className="font-serif text-3xl">Add another company</h2>
    <form className="flex w-full items-center border-b border-ink/30 focus-within:border-ink" onSubmit={e => { e.preventDefault(); void search(query); }}>
      <label htmlFor="practice-search" className="sr-only">Type a brand or company</label>
      <input id="practice-search" value={query} maxLength={200} onChange={e => setQuery(e.target.value)}
        placeholder="Type a brand or company: “Nike”, “Instagram”…"
        className="min-w-0 flex-1 bg-transparent py-2 font-mono text-sm placeholder:text-faded focus:outline-none" />
      <button type="submit" disabled={busy || !query.trim()} className="px-2 font-mono text-sm hover:text-faded disabled:opacity-30">
        {busy ? "Searching…" : "Search →"}
      </button>
    </form>
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-mono text-xs uppercase tracking-[0.2em] text-faded">Popular</span>
      {POPULAR.map(name => <button key={name} type="button" disabled={busy} onClick={() => void search(name)}
        className="rounded-full border border-ink/20 bg-card px-3 py-1 text-sm hover:border-ink disabled:opacity-50">{name}</button>)}
    </div>
    <p role="status" aria-live="polite" className="font-mono text-sm">
      {busy ? "Looking up companies… the first search for a brand can take a few seconds." : error}
    </p>
    {result && !companies.length && <p className="text-faded">
      No tradeable companies found for “{query}”.{result.unavailable.length ? ` ${result.unavailable.map(u => `${u.brand} belongs to ${u.parent}`).join("; ")}, which isn't in the catalog.` : " Try another brand."}
    </p>}
    {companies.map(asset => <article key={asset.assetId} className="rounded-sm border border-rule bg-card p-4">
      <h3 className="font-serif text-xl">{asset.company} <span className="font-mono text-sm text-faded">{asset.ticker}</span></h3>
      <p className="mt-1 text-sm text-faded">
        {asset.why}{owned.includes(asset.ticker) && " · You already own some. Buying more adds to it."}
      </p>
      <PracticeBuy key={asset.ticker} ticker={asset.ticker} company={asset.company} onBought={onBought} />
    </article>)}
  </section>;
}
