"use client";

import { useState } from "react";
import Link from "next/link";
import { BUY_AMOUNTS_CENTS, buy, formatDate, formatMoney, gameDate, newPractice, priceOn, readPractice, savePractice, type Practice, type Series } from "@/lib/practice";

// A finished run can't take new buys, so buying from it starts a fresh run instead.
const current = (saved: Practice) => (saved.finished ? newPractice() : saved);
import { loadPrices } from "@/lib/price-client";

// "Practice buying" on a result card: not real money, real past prices, saved on this device.
// On the practice page itself, `onBought` hands the updated game back so it shows right away.
export default function PracticeBuy({ ticker, company, onBought }: { ticker: string; company: string; onBought?: (game: Practice) => void }) {
  const [game, setGame] = useState<Practice | null>(null);
  const [series, setSeries] = useState<Series | null>(null);
  const [amount, setAmount] = useState(BUY_AMOUNTS_CENTS[1]);
  const [bought, setBought] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [freshRun, setFreshRun] = useState(false);

  async function open() {
    setLoading(true); setError("");
    try {
      const points = await loadPrices(ticker);
      const saved = readPractice(localStorage);
      setSeries(points); setGame(current(saved)); setFreshRun(Boolean(saved.finished));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Practice mode needs browser storage, which is blocked here.");
    } finally { setLoading(false); }
  }

  if (!game || !series) {
    return <div className="mt-4">
      <button type="button" onClick={open} disabled={loading} className="rounded-sm border border-ink/30 px-4 py-2 font-mono text-xs uppercase tracking-widest hover:border-ink disabled:opacity-50">
        {loading ? "Loading real prices…" : "Practice buying"}
      </button>
      {error && <p role="status" className="mt-2 font-mono text-xs">{error}</p>}
    </div>;
  }

  const date = gameDate(game);
  const price = priceOn(series, date);
  if (bought !== null) {
    return <div role="status" className="mt-4 rounded-sm bg-sage p-4 text-sage-ink">
      <p className="font-medium">✓ You bought {formatMoney(bought)} of {company} (practice)</p>
      <p className="mt-1 font-mono text-xs">At the real closing price on {formatDate(date)}. Cash left: {formatMoney(game.cashCents)}</p>
      <div className="mt-3 flex flex-wrap gap-4 font-mono text-xs">
        {onBought ? <span>Added to your portfolio above.</span> : <Link href="/practice" className="underline underline-offset-4">Open practice portfolio →</Link>}
        <button type="button" className="underline underline-offset-4" onClick={() => setBought(null)}>Buy more</button>
      </div>
    </div>;
  }

  const canAfford = amount <= game.cashCents;
  return <div className="mt-4 rounded-sm border border-rule p-4">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <p className="font-medium">Practice buy: {company} ({ticker})</p>
      <span className="rounded-full bg-blush px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest">Practice · real past prices</span>
    </div>
    <p className="mt-2 font-mono text-xs">
      {price ? <>Practice date: {formatDate(date)} · {ticker} closed at <strong>${price.close.toFixed(2)}</strong></> : <>No price yet for {formatDate(date)}.</>}
    </p>
    <fieldset className="mt-3">
      <legend className="font-mono text-xs text-faded">How much?</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {BUY_AMOUNTS_CENTS.map(cents => <button key={cents} type="button" aria-pressed={amount === cents} onClick={() => setAmount(cents)}
          className={`rounded-full border px-4 py-1.5 font-mono text-sm ${amount === cents ? "border-ink bg-ink text-paper" : "border-ink/30 hover:border-ink"}`}>
          {formatMoney(cents)}
        </button>)}
      </div>
    </fieldset>
    <p className="mt-3 font-mono text-xs">Cash: {formatMoney(game.cashCents)}</p>
    {freshRun && <p className="mt-2 text-sm text-faded">Your last practice run is finished. Buying starts a new run with $100.</p>}
    {error && <p role="status" className="mt-2 font-mono text-xs">{error}</p>}
    <div className="mt-3 flex flex-wrap gap-3">
      <button type="button" disabled={!canAfford || !price} onClick={() => {
        try {
          const next = buy(current(readPractice(localStorage)), { ticker, company }, amount, series);
          savePractice(localStorage, next);
          setGame(next); setBought(amount); setError(""); setFreshRun(false);
          onBought?.(next);
        } catch (e) { setError(e instanceof Error ? e.message : "Could not save this practice buy."); }
      }} className="rounded-sm bg-ink px-4 py-2 font-mono text-xs uppercase tracking-widest text-paper disabled:opacity-40">
        {canAfford ? `Buy ${formatMoney(amount)} (practice)` : "Not enough cash"}
      </button>
      <button type="button" onClick={() => setGame(null)} className="font-mono text-xs underline underline-offset-4">Cancel</button>
    </div>
  </div>;
}
