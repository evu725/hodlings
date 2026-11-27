// Practice trading: not real money, REAL past prices. A game starts about three months ago;
// "Next day" steps forward one weekday at a time through what actually happened, until today.
import type { PricePoint } from "./prices";

export const PRACTICE_KEY = "hodlings-practice-v2";
export const START_CENTS = 100_00; // $100 to practice with (not real money)
export const BUY_AMOUNTS_CENTS = [5_00, 10_00, 25_00];
export const START_WEEKDAYS_AGO = 65; // about three months of trading days
const MAX_HOLDINGS = 30;

export type Series = PricePoint[];
// Each buy is a lot. `units` = how much stock the dollars bought, measured in adjusted price
// (so splits and dividends don't distort the replay).
export type Lot = { date: string; cents: number; units: number };
export type Holding = { ticker: string; company: string; lots: Lot[] };
const MAX_LOTS = 100;
// A finished sale, kept so the end-of-run report still counts companies you sold.
export type Sale = { ticker: string; company: string; investedCents: number; soldCents: number; date: string };
export type Practice = { startDate: string; day: number; cashCents: number; holdings: Holding[]; sold?: Sale[]; finished?: boolean };
const MAX_SALES = 100;
type Store = Pick<Storage, "getItem" | "setItem">;

const iso = (date: Date) => date.toISOString().slice(0, 10);
/** Moves forward (or back, for negative n) by weekdays, skipping Saturday and Sunday. */
export function addWeekdays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  const step = n < 0 ? -1 : 1;
  for (let left = Math.abs(n); left > 0;) {
    d.setUTCDate(d.getUTCDate() + step);
    const weekday = d.getUTCDay();
    if (weekday !== 0 && weekday !== 6) left--;
  }
  return iso(d);
}

export function newPractice(today = new Date()): Practice {
  return { startDate: addWeekdays(iso(today), -START_WEEKDAYS_AGO), day: 0, cashCents: START_CENTS, holdings: [] };
}
export const gameDate = (game: Practice) => addWeekdays(game.startDate, game.day);

/** The latest real close on or before `date` (holidays carry the last price forward). */
export function priceOn(series: Series, date: string): PricePoint | null {
  let found: PricePoint | null = null;
  for (const point of series) { if (point.date > date) break; found = point; }
  return found;
}
/** Real % change on `date`, or null when the market was closed that day. */
export function moveOn(series: Series, date: string): number | null {
  const index = series.findIndex(point => point.date === date);
  return index > 0 ? series[index].adj / series[index - 1].adj - 1 : null;
}
/** Dollars put in as of `date` (all buys if no date). */
export function investedCents(holding: Holding, date?: string): number {
  return holding.lots.reduce((sum, lot) => (!date || lot.date <= date ? sum + lot.cents : sum), 0);
}
/** What the holding was worth at the close on `date`. */
export function valueCents(holding: Holding, series: Series | undefined, date: string): number {
  const price = series && priceOn(series, date);
  if (!price) return investedCents(holding, date);
  const units = holding.lots.reduce((sum, lot) => (lot.date <= date ? sum + lot.units : sum), 0);
  return Math.round(units * price.adj);
}
export type HistoryPoint = { date: string; valueCents: number; investedCents: number; close: number };
/** One point per real trading day from the first buy up to `date`: for the holding's chart. */
export function holdingHistory(holding: Holding, series: Series, date: string): HistoryPoint[] {
  const first = holding.lots.reduce((min, lot) => (lot.date < min ? lot.date : min), holding.lots[0]?.date ?? date);
  return series.filter(p => p.date >= first && p.date <= date)
    .map(p => ({ date: p.date, valueCents: valueCents(holding, series, p.date), investedCents: investedCents(holding, p.date), close: p.close }));
}

export function buy(game: Practice, company: { ticker: string; company: string }, cents: number, series: Series): Practice {
  if (game.finished) throw new Error("Your last practice run is finished. Start a new one on the practice page.");
  if (!Number.isInteger(cents) || cents <= 0) throw new Error("Choose an amount to buy.");
  if (cents > game.cashCents) throw new Error("Not enough cash left.");
  const price = priceOn(series, gameDate(game));
  if (!price) throw new Error("There's no price for this company on this date yet.");
  const lot = { date: gameDate(game), cents, units: cents / price.adj };
  const existing = game.holdings.find(h => h.ticker === company.ticker);
  if (!existing && game.holdings.length >= MAX_HOLDINGS) throw new Error("Your practice portfolio is full.");
  if (existing && existing.lots.length >= MAX_LOTS) throw new Error("That's a lot of buys! Sell this one before buying more.");
  const holdings = existing
    ? game.holdings.map(h => h === existing ? { ...h, lots: [...h.lots, lot] } : h)
    : [...game.holdings, { ticker: company.ticker, company: company.company.slice(0, 120), lots: [lot] }];
  return { ...game, cashCents: game.cashCents - cents, holdings };
}
export function sellAll(game: Practice, ticker: string, series: Series | undefined): Practice {
  const holding = game.holdings.find(h => h.ticker === ticker);
  if (!holding) return game;
  const date = gameDate(game), soldCents = valueCents(holding, series, date);
  const sale: Sale = { ticker, company: holding.company, investedCents: investedCents(holding), soldCents, date };
  return { ...game, cashCents: game.cashCents + soldCents, holdings: game.holdings.filter(h => h !== holding),
    sold: [...(game.sold ?? []), sale].slice(-MAX_SALES) };
}
/** End the run now (any day) and show the results. */
export const finishRun = (game: Practice): Practice => ({ ...game, finished: true });
/** Next weekday, but never past the latest real close we have. */
export function canAdvance(game: Practice, latestDate: string): boolean {
  return addWeekdays(gameDate(game), 1) <= latestDate;
}
export const nextDay = (game: Practice): Practice => ({ ...game, day: game.day + 1 });

/** Weekdays from `from` to `to` (0 if `to` isn't later). */
export function weekdaysBetween(from: string, to: string): number {
  let count = 0;
  for (let date = from; date < to; date = addWeekdays(date, 1)) count++;
  return count;
}
/** Total days in this run: from the start to the latest real close. */
export const totalDays = (game: Practice, latestDate: string) => weekdaysBetween(game.startDate, latestDate);
/** Jump ahead up to `days` weekdays, stopping at the latest real close. */
export function advanceBy(game: Practice, days: number, latestDate: string): Practice {
  return { ...game, day: Math.min(game.day + Math.max(0, days), Math.max(game.day, totalDays(game, latestDate))) };
}

export type PickResult = { ticker: string; company: string; changePct: number; soldOn?: string };
/** End-of-run summary: best and worst picks (held or sold), plus a plain-English lesson. */
export function finalReport(game: Practice, prices: Record<string, Series | undefined>) {
  const date = gameDate(game);
  const held: PickResult[] = game.holdings
    .map(h => ({ ticker: h.ticker, company: h.company, changePct: valueCents(h, prices[h.ticker], date) / investedCents(h) - 1 }));
  const sold: PickResult[] = (game.sold ?? [])
    .map(s => ({ ticker: s.ticker, company: s.company, changePct: s.soldCents / s.investedCents - 1, soldOn: s.date }));
  const picks = [...held, ...sold].sort((a, b) => b.changePct - a.changePct);
  const ups = picks.filter(p => p.changePct > 0).length, downs = picks.filter(p => p.changePct < 0).length;
  const lesson = !picks.length
    ? "You didn't buy anything this run. Try buying a company or two next time."
    : !held.length
      ? "You sold everything before the end, which locked in your result. Prices kept moving after you sold, for better or worse."
    : picks.length === 1
      ? "With only one company, your whole result rode on it. Spreading money across a few companies makes any one bad day hurt less."
      : ups && downs
        ? "Some picks went up while others fell. Spreading your money out smoothed the ride."
        : ups
          ? "Everything you held went up this time. That doesn't always happen, so it's worth trying another run."
          : "Everything you held fell this time. That happens. Real investing plays out over years, not a few months.";
  return { ...summary(game, prices), picks, best: picks[0], worst: picks.length > 1 ? picks.at(-1) : undefined, lesson };
}

export function summary(game: Practice, prices: Record<string, Series | undefined>) {
  const date = gameDate(game);
  const investedValue = game.holdings.reduce((sum, h) => sum + valueCents(h, prices[h.ticker], date), 0);
  const totalCents = game.cashCents + investedValue;
  const changeCents = totalCents - START_CENTS;
  return { totalCents, investedValue, changeCents, changePct: changeCents / START_CENTS };
}

const TIPS = [
  "Pick an amount and buy a company you know. Then press Next day to see what really happened.",
  "Prices move every day. A drop isn't a loss until you sell.",
  "Spreading money across a few companies means one bad day hurts less.",
  "Big daily swings are normal. Reacting to every move usually costs more than it saves.",
  "Prices often jump on earnings reports and news. Nobody knew these moves in advance.",
  "Selling locks in your gain or loss. Holding means it can still change.",
  "Real investing works over years, not days. This replay just speeds things up.",
];
export const tipFor = (day: number) => TIPS[Math.min(day, TIPS.length - 1)];

export const formatMoney = (cents: number) => (cents < 0 ? "−$" : "$") + (Math.abs(cents) / 100).toFixed(2);
export const formatPct = (fraction: number) => `${fraction >= 0 ? "▲ +" : "▼ −"}${Math.abs(fraction * 100).toFixed(1)}%`;
export const formatDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function valid(value: unknown): value is Practice {
  const p = value as Practice;
  return Boolean(p && typeof p.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.startDate)
    && Number.isInteger(p.day) && p.day >= 0 && Number.isInteger(p.cashCents) && p.cashCents >= 0
    && Array.isArray(p.holdings) && p.holdings.length <= MAX_HOLDINGS
    && p.holdings.every(h => h && typeof h.ticker === "string" && typeof h.company === "string"
      && Array.isArray(h.lots) && h.lots.length > 0 && h.lots.length <= MAX_LOTS
      && h.lots.every(l => l && /^\d{4}-\d{2}-\d{2}$/.test(l.date) && Number.isInteger(l.cents) && l.cents > 0 && Number.isFinite(l.units) && l.units > 0))
    && (p.sold === undefined || (Array.isArray(p.sold) && p.sold.length <= MAX_SALES && p.sold.every(x => x && typeof x.ticker === "string"
      && typeof x.company === "string" && Number.isInteger(x.investedCents) && x.investedCents > 0 && Number.isInteger(x.soldCents) && x.soldCents >= 0
      && /^\d{4}-\d{2}-\d{2}$/.test(x.date))))
    && (p.finished === undefined || typeof p.finished === "boolean"));
}
/** The saved game, or a fresh one if nothing (or nothing valid) is saved. */
export function readPractice(storage: Pick<Store, "getItem">, today = new Date()): Practice {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PRACTICE_KEY) ?? "null");
    return valid(parsed) ? parsed : newPractice(today);
  } catch { return newPractice(today); }
}
export function savePractice(storage: Store, game: Practice) {
  storage.setItem(PRACTICE_KEY, JSON.stringify(game));
}
