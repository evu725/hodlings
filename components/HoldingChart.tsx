"use client";

import { useEffect, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatDate, formatMoney, formatPct, type HistoryPoint } from "@/lib/practice";

// Value of the user's practice money in one company, from the first buy to the current
// practice day (never later, so it can't spoil what happens next). The faint line is what
// they put in; above it they're up, below it they're down.
const HEIGHT = 120;
const PAD = { top: 12, right: 10, bottom: 10, left: 10 };

export default function HoldingChart({ history, company }: { history: HistoryPoint[]; company: string }) {
  // A callback ref, so measuring starts whenever the chart box appears (it doesn't exist
  // on day 0, before there are two points to draw).
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);

  if (history.length < 2) {
    return <p className="mt-3 font-mono text-xs text-faded">Press Next day to start the chart.</p>;
  }

  const n = history.length;
  const all = history.flatMap(p => [p.valueCents, p.investedCents]);
  let min = Math.min(...all), max = Math.max(...all);
  const room = Math.max((max - min) * 0.15, max * 0.01); // keep small moves visible but not exaggerated
  min -= room; max += room;
  const plotW = Math.max(1, width - PAD.left - PAD.right), plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (n === 1 ? 0 : (i * plotW) / (n - 1));
  const y = (cents: number) => PAD.top + ((max - cents) / (max - min)) * plotH;

  const valuePath = history.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.valueCents).toFixed(1)}`).join("");
  // Step line: what you put in only changes on days you buy more.
  const investedPath = history.map((p, i) => i ? `H${x(i).toFixed(1)}V${y(p.investedCents).toFixed(1)}` : `M${x(0).toFixed(1)},${y(p.investedCents).toFixed(1)}`).join("");

  const last = history[n - 1];
  const shown = active === null ? null : history[active];
  const indexAt = (clientX: number) => {
    const rect = box!.getBoundingClientRect();
    return Math.max(0, Math.min(n - 1, Math.round(((clientX - rect.left - PAD.left) / plotW) * (n - 1))));
  };
  const onKey = (event: KeyboardEvent) => {
    const current = active ?? n - 1;
    const next = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: n - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(Math.max(0, Math.min(n - 1, next)));
  };
  const change = (p: HistoryPoint) => (p.valueCents - p.investedCents) / p.investedCents;

  return <div className="mt-3">
    <div
      ref={setBox}
      className="relative rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ink"
      style={{ height: HEIGHT }}
      tabIndex={0}
      role="img"
      aria-label={`Chart of your practice money in ${company} from ${formatDate(history[0].date)} to ${formatDate(last.date)}: put in ${formatMoney(last.investedCents)}, now worth ${formatMoney(last.valueCents)}. Use the left and right arrow keys to read each day.`}
      onPointerMove={(e: PointerEvent) => setActive(indexAt(e.clientX))}
      onPointerLeave={() => setActive(null)}
      onFocus={() => setActive(n - 1)}
      onBlur={() => setActive(null)}
      onKeyDown={onKey}
    >
      {width > 0 && <svg width={width} height={HEIGHT} aria-hidden="true" className="block">
        <path d={investedPath} fill="none" stroke="var(--faded)" strokeWidth={1} opacity={0.6} />
        <path d={valuePath} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {shown && <line x1={x(active!)} x2={x(active!)} y1={PAD.top - 6} y2={HEIGHT - PAD.bottom + 4} stroke="var(--faded)" strokeWidth={1} />}
        <circle cx={x(active ?? n - 1)} cy={y((shown ?? last).valueCents)} r={4} fill="var(--ink)" stroke="var(--card)" strokeWidth={2} />
      </svg>}
      {shown && width > 0 && <div
        role="status"
        className="pointer-events-none absolute -top-2 z-10 -translate-y-full rounded-sm border border-rule bg-card px-3 py-2 font-mono text-xs shadow-sm"
        style={{ left: Math.min(Math.max(x(active!) - 80, 0), Math.max(0, width - 170)), width: 170 }}
      >
        <p className="text-sm font-bold">{formatMoney(shown.valueCents)}</p>
        <p className="text-faded">{formatDate(shown.date)}</p>
        <p>{formatPct(change(shown))} vs what you put in</p>
        <p className="text-faded">Closed at ${shown.close.toFixed(2)}</p>
      </div>}
    </div>
    <div className="mt-1 flex justify-between font-mono text-[11px] text-faded">
      <span>{formatDate(history[0].date)}</span>
      <span>{formatDate(last.date)}</span>
    </div>
    <div className="mt-2 flex flex-wrap items-center gap-4 font-mono text-[11px] text-faded">
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-0.5 w-4 rounded-full bg-ink" />Your money</span>
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-px w-4 bg-faded opacity-60" />What you put in</span>
      <details className="ml-auto">
        <summary className="cursor-pointer underline underline-offset-4">Show as table</summary>
        <table className="mt-2 w-full text-left">
          <thead><tr><th className="pr-3 font-normal">Date</th><th className="pr-3 font-normal">Closed at</th><th className="pr-3 font-normal">Put in</th><th className="font-normal">Worth</th></tr></thead>
          <tbody>{history.map(p => <tr key={p.date} className="text-ink">
            <td className="pr-3">{formatDate(p.date)}</td><td className="pr-3">${p.close.toFixed(2)}</td><td className="pr-3">{formatMoney(p.investedCents)}</td><td>{formatMoney(p.valueCents)}</td>
          </tr>)}</tbody>
        </table>
      </details>
    </div>
  </div>;
}
