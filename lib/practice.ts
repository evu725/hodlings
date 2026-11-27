// Practice trading: pretend money, REAL past prices. A game starts about three months ago;
// "Next day" steps forward one weekday at a time through what actually happened, until today.
import type { PricePoint } from "./prices";

export const PRACTICE_KEY = "hodlings-practice-v2";
export const START_CENTS = 100_00; // $100 of pretend money
export const BUY_AMOUNTS_CENTS = [5_00, 10_00, 25_00];
export const START_WEEKDAYS_AGO = 65; // about three months of trading days
const MAX_HOLDINGS = 30;

export type Series = PricePoint[];
// `units` = how much of the stock the dollars bought, measured in adjusted price
// (so splits and dividends don't distort the replay).
export type Holding = { ticker: string; company: string; investedCents: number; units: number };
export type Practice = { startDate: string; day: number; cashCents: number; holdings: Holding[] };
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
export function valueCents(holding: Holding, series: Series | undefined, date: string): number {
  const price = series && priceOn(series, date);
  return price ? Math.round(holding.units * price.adj) : holding.investedCents;
}

export function buy(game: Practice, company: { ticker: string; company: string }, cents: number, series: Series): Practice {
  if (!Number.isInteger(cents) || cents <= 0) throw new Error("Choose an amount to buy.");
  if (cents > game.cashCents) throw new Error("Not enough pretend cash left.");
  const price = priceOn(series, gameDate(game));
  if (!price) throw new Error("There's no price for this company on this date yet.");
  const units = cents / price.adj;
  const existing = game.holdings.find(h => h.ticker === company.ticker);
  if (!existing && game.holdings.length >= MAX_HOLDINGS) throw new Error("Your practice portfolio is full.");
  const holdings = existing
    ? game.holdings.map(h => h === existing ? { ...h, investedCents: h.investedCents + cents, units: h.units + units } : h)
    : [...game.holdings, { ticker: company.ticker, company: company.company.slice(0, 120), investedCents: cents, units }];
  return { ...game, cashCents: game.cashCents - cents, holdings };
}
export function sellAll(game: Practice, ticker: string, series: Series | undefined): Practice {
  const holding = game.holdings.find(h => h.ticker === ticker);
  if (!holding) return game;
  return { ...game, cashCents: game.cashCents + valueCents(holding, series, gameDate(game)), holdings: game.holdings.filter(h => h !== holding) };
}
/** Next weekday, but never past the latest real close we have. */
export function canAdvance(game: Practice, latestDate: string): boolean {
  return addWeekdays(gameDate(game), 1) <= latestDate;
}
export const nextDay = (game: Practice): Practice => ({ ...game, day: game.day + 1 });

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
      && Number.isInteger(h.investedCents) && h.investedCents > 0 && Number.isFinite(h.units) && h.units > 0));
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
