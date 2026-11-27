"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { advanceBy, canAdvance, finalReport, finishRun, formatDate, formatMoney, formatPct, gameDate, holdingHistory, investedCents, moveOn, newPractice, nextDay, priceOn, readPractice, savePractice, sellAll, START_CENTS, summary, tipFor, totalDays, valueCents, type Practice, type Series } from "@/lib/practice";
import HoldingChart from "./HoldingChart";
import PracticeAddCompany from "./PracticeAddCompany";
import { loadPrices } from "@/lib/price-client";

const up = "bg-sage text-sage-ink", down = "bg-blush text-ink";

export default function PracticePortfolio() {
  const [game, setGame] = useState<Practice | null>(null);
  const [prices, setPrices] = useState<Record<string, Series>>({});
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    Promise.resolve().then(() => {
      try { setGame(readPractice(localStorage)); }
      catch { setGame(newPractice()); setError("Practice mode needs browser storage, which is blocked here. Progress won't be saved."); }
    });
  }, []);

  // Load real price history for anything held.
  const missing = game?.holdings.map(h => h.ticker).filter(t => !prices[t]).join(",") ?? "";
  useEffect(() => {
    if (!missing) return;
    let active = true;
    for (const ticker of missing.split(",")) {
      loadPrices(ticker)
        .then(points => { if (active) setPrices(current => ({ ...current, [ticker]: points })); })
        .catch(e => { if (active) setError(e instanceof Error ? e.message : "Price history is unavailable right now."); });
    }
    return () => { active = false; };
  }, [missing]);

  function update(next: Practice, message = "") {
    setGame(next); setNote(message);
    try { savePractice(localStorage, next); setError(""); }
    catch { setError("Could not save your practice portfolio in this browser."); }
  }

  if (!game) return <main className="min-h-screen bg-paper px-5 py-10 text-ink"><p className="mx-auto max-w-3xl">Loading practice portfolio…</p></main>;
  const date = gameDate(game);
  const { totalCents, changeCents, changePct } = summary(game, prices);
  const latest = Object.values(prices).map(s => s.at(-1)?.date ?? "").sort().at(-1) ?? "";
  const pricesReady = game.holdings.every(h => prices[h.ticker]);
  const atEnd = Boolean(latest) && pricesReady && !canAdvance(game, latest);
  const total = latest ? totalDays(game, latest) : 0;
  const ended = atEnd || Boolean(game.finished);
  const report = ended ? finalReport(game, prices) : null;
  const hasActivity = game.holdings.length > 0 || (game.sold?.length ?? 0) > 0;
  const endRun = () => update(finishRun(game));
  // Reaching the latest real prices finishes the run, the same as "End run".
  const settle = (next: Practice) => (latest && !canAdvance(next, latest) ? finishRun(next) : next);
  const playAgain = () => update(newPractice(), "Started a new practice run.");

  return <main className="min-h-screen bg-paper px-5 py-10 text-ink"><div className="mx-auto max-w-3xl space-y-6">
    <Link href="/" className="font-mono text-sm underline">← Back to discovery</Link>
    <div className="space-y-3">
      <span className="inline-block rounded-full bg-blush px-3 py-1 font-mono text-xs uppercase tracking-widest">Practice mode · not real money</span>
      <h1 className="font-serif text-5xl">Practice portfolio</h1>
      <p className="text-faded">You have {formatMoney(START_CENTS)} to practice with, starting about three months ago. Buy a company, then tap Next day to see what really happened to its price.</p>
    </div>

    <section className="rounded-sm border border-rule bg-card p-5" aria-labelledby="totals">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p id="totals" className="font-mono text-xs uppercase tracking-[0.2em] text-faded">Day {game.day}{total ? ` of ${total}` : ""} · {formatDate(date)}</p>
          <p className="mt-1 font-serif text-4xl">{formatMoney(totalCents)}</p>
          <p className="mt-1 font-mono text-sm">
            <span className={`rounded-full px-2 py-0.5 ${changeCents >= 0 ? up : down}`}>{formatPct(changePct)}</span>
            {" "}{changeCents >= 0 ? "+" : ""}{formatMoney(changeCents)} since you started
          </p>
        </div>
        {!ended && <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={!game.holdings.length || !pricesReady} onClick={() => update(settle(nextDay(game)))}
            className="rounded-sm bg-ink px-5 py-3 font-mono text-sm text-paper disabled:opacity-40">
            Next day →
          </button>
          <button type="button" disabled={!game.holdings.length || !pricesReady} onClick={() => update(settle(advanceBy(game, 5, latest)))}
            className="rounded-sm border border-ink/30 px-4 py-3 font-mono text-sm hover:border-ink disabled:opacity-40">
            Skip a week →→
          </button>
          {hasActivity && <button type="button" onClick={endRun} className="px-2 py-3 font-mono text-xs underline underline-offset-4 hover:text-faded">
            End run
          </button>}
        </div>}
      </div>
      {total > 0 && !ended && <div className="mt-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-paper" role="progressbar" aria-label="Practice run progress"
          aria-valuemin={0} aria-valuemax={total} aria-valuenow={game.day} aria-valuetext={`Day ${game.day} of ${total}`}>
          <div className="h-full rounded-full bg-ink transition-[width]" style={{ width: `${Math.min(100, (game.day / total) * 100)}%` }} />
        </div>
        <p className="mt-1 text-right font-mono text-[11px] text-faded">Ends {formatDate(latest)}, the latest real prices</p>
      </div>}
      <p className="mt-3 font-mono text-xs text-faded">Cash: {formatMoney(game.cashCents)}</p>
      {!ended && !game.holdings.length && (game.sold?.length ?? 0) > 0 && <p className="mt-3 text-sm">
        You&rsquo;ve sold everything. <button type="button" className="font-medium underline" onClick={endRun}>See my results</button>, or buy another company below to keep going.
      </p>}
    </section>

    {report && <section aria-labelledby="run-complete" className="rounded-sm border border-ink bg-card p-5">
      <h2 id="run-complete" className="font-serif text-3xl">🏁 Practice run complete</h2>
      <p className="mt-1 font-mono text-xs text-faded">{formatDate(game.startDate)} → {formatDate(date)} · {game.day} trading days{game.finished && !atEnd ? " · ended early" : ""}</p>
      <p className="mt-4 text-lg">
        You turned {formatMoney(START_CENTS)} into <strong>{formatMoney(report.totalCents)}</strong>{" "}
        <span className={`rounded-full px-2 py-0.5 font-mono text-sm ${report.changeCents >= 0 ? up : down}`}>{formatPct(report.changePct)}</span>
      </p>
      {report.best && <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-sm">
        <dt className="text-faded">{report.worst ? "Best pick" : "Your pick"}</dt>
        <dd>{report.best.company} <span className={`rounded-full px-2 py-0.5 text-xs ${report.best.changePct >= 0 ? up : down}`}>{formatPct(report.best.changePct)}</span>{report.best.soldOn && <span className="text-xs text-faded"> sold {formatDate(report.best.soldOn)}</span>}</dd>
        {report.worst && <><dt className="text-faded">Worst pick</dt>
        <dd>{report.worst.company} <span className={`rounded-full px-2 py-0.5 text-xs ${report.worst.changePct >= 0 ? up : down}`}>{formatPct(report.worst.changePct)}</span>{report.worst.soldOn && <span className="text-xs text-faded"> sold {formatDate(report.worst.soldOn)}</span>}</dd></>}
      </dl>}
      <p className="mt-4 text-sm">💡 {report.lesson}</p>
      <button type="button" onClick={playAgain} className="mt-5 rounded-sm bg-ink px-5 py-3 font-mono text-sm text-paper">Play again</button>
    </section>}

    {!ended && <p className="rounded-sm border-l-4 border-sage bg-card p-4 text-sm">💡 {tipFor(game.day)}</p>}
    <p role="status" aria-live="polite" className="font-mono text-sm">{error || note}</p>

    <section aria-label="Your practice holdings" className="space-y-3">
      {!game.holdings.length ? !ended && <p className="text-faded">
        Nothing bought yet. Search for a company below, or <Link href="/" className="underline">find companies from the brands you use</Link>.
      </p> : game.holdings.map(h => {
        const series = prices[h.ticker];
        const put = investedCents(h), value = valueCents(h, series, date), gain = value - put;
        const price = series && priceOn(series, date), move = series ? moveOn(series, date) : null;
        return <article key={h.ticker} className="rounded-sm border border-rule bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-serif text-xl">{h.company} <span className="font-mono text-sm text-faded">{h.ticker}</span></h2>
            <p className="mt-1 font-mono text-xs text-faded">
              Put in {formatMoney(put)} → now {formatMoney(value)} ({gain >= 0 ? "+" : ""}{formatMoney(gain)})
              {price && <> · closed at ${price.close.toFixed(2)}</>}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {series && (move === null
              ? <span className="font-mono text-xs text-faded">Market closed</span>
              : <span className={`rounded-full px-2 py-0.5 font-mono text-xs ${move >= 0 ? up : down}`} title="Real change on this day">{formatPct(move)} that day</span>)}
            {!ended && <button type="button" disabled={!series} onClick={() => update(sellAll(game, h.ticker, series), `Sold ${h.company} for ${formatMoney(value)} (practice).`)}
              className="rounded-sm border border-ink/30 px-3 py-1.5 font-mono text-xs hover:border-ink disabled:opacity-40">Sell all</button>}
          </div>
          </div>
          {series && <HoldingChart history={holdingHistory(h, series, date)} company={h.company} />}
        </article>;
      })}
    </section>

    {!ended && <PracticeAddCompany owned={game.holdings.map(h => h.ticker)} onBought={next => { setGame(next); setNote(""); }} />}

    {!ended && <div className="flex flex-wrap gap-4 border-t border-rule pt-4 font-mono text-xs">
      <button type="button" className="underline underline-offset-4" onClick={() => {
        if (window.confirm("Start over with $100? This clears your practice portfolio.")) update(newPractice(), "Started a new practice game.");
      }}>Reset and start over</button>
    </div>}
    <p className="font-mono text-xs text-faded">Not real money. Uses real past closing prices (data from Tiingo). Past moves don&rsquo;t predict future ones. Not investment advice.</p>
  </div></main>;
}
