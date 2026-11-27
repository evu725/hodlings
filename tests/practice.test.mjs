import test from 'node:test';
import assert from 'node:assert/strict';
import { newPractice, addWeekdays, gameDate, priceOn, moveOn, buy, sellAll, nextDay, canAdvance, summary, holdingHistory, investedCents, weekdaysBetween, totalDays, advanceBy, finalReport, finishRun, readPractice, savePractice, formatMoney, formatPct, START_CENTS } from '../lib/practice.ts';

const spotify = { ticker: 'SPOT', company: 'Spotify Technology' };
// Real-looking closes: Mon Oct 6 .. Fri Oct 10, 2025 (no weekend rows)
const SPOT = [
  { date: '2025-10-06', close: 400, adj: 400 }, { date: '2025-10-07', close: 410, adj: 410 },
  { date: '2025-10-08', close: 369, adj: 369 }, { date: '2025-10-10', close: 405.9, adj: 405.9 }, // Oct 9: market closed
];
const game = { startDate: '2025-10-06', day: 0, cashCents: START_CENTS, holdings: [] };

test('weekdays skip Saturday and Sunday in both directions', () => {
  assert.equal(addWeekdays('2025-10-10', 1), '2025-10-13'); // Fri -> Mon
  assert.equal(addWeekdays('2025-10-13', -1), '2025-10-10');
  assert.equal(addWeekdays('2025-10-06', 4), '2025-10-10');
});
test('a new game starts about three months back with $100', () => {
  const g = newPractice(new Date('2026-11-26T12:00:00Z'));
  assert.equal(g.cashCents, START_CENTS);
  assert.ok(g.startDate < '2026-09-01' && g.startDate > '2026-08-15', g.startDate);
});
test('prices carry over closed days and moves are real day-over-day changes', () => {
  assert.equal(priceOn(SPOT, '2025-10-09').close, 369);
  assert.equal(priceOn(SPOT, '2025-10-01'), null);
  assert.equal(moveOn(SPOT, '2025-10-07'), 410 / 400 - 1);
  assert.equal(moveOn(SPOT, '2025-10-09'), null, 'market closed');
  assert.equal(moveOn(SPOT, '2025-10-06'), null, 'no earlier day to compare');
});
test('buying at the real close, then replaying days, follows the real price', () => {
  let g = buy(game, spotify, 1000, SPOT); // $10 at $400
  assert.equal(g.cashCents, 9000);
  g = nextDay(g); // Oct 7: 410 (+2.5%)
  assert.equal(summary(g, { SPOT }).investedValue, 1025);
  g = nextDay(g); // Oct 8: 369 (-10%)
  assert.equal(gameDate(g), '2025-10-08');
  assert.equal(summary(g, { SPOT }).investedValue, 923);
  const sold = sellAll(g, 'SPOT', SPOT);
  assert.equal(sold.cashCents, 9000 + 923);
  assert.equal(summary(sold, { SPOT }).changeCents, -77);
});
test('repeat buys add up at each day\'s price', () => {
  let g = buy(game, spotify, 1000, SPOT);
  g = buy(nextDay(g), spotify, 1000, SPOT); // second $10 at $410
  assert.equal(g.holdings.length, 1);
  assert.equal(investedCents(g.holdings[0]), 2000);
  assert.equal(summary(g, { SPOT }).investedValue, 2025); // first lot gained 2.5%
});
test('the chart history follows each trading day from the first buy, adding later buys when they happen', () => {
  let g = buy(nextDay(game), spotify, 1000, SPOT);      // Oct 7 at 410
  g = buy(nextDay(g), spotify, 500, SPOT);               // Oct 8 at 369
  g = nextDay(nextDay(g));                                // Oct 10
  const history = holdingHistory(g.holdings[0], SPOT, gameDate(g));
  assert.deepEqual(history.map(p => p.date), ['2025-10-07', '2025-10-08', '2025-10-10'], 'no point for the closed day');
  assert.deepEqual(history.map(p => p.investedCents), [1000, 1500, 1500]);
  assert.equal(history[0].valueCents, 1000);
  assert.equal(history[1].valueCents, Math.round((1000 / 410) * 369 + 500));
  assert.equal(history[2].close, 405.9);
  assert.equal(holdingHistory(g.holdings[0], SPOT, '2025-10-07').length, 1, 'never shows the future');
});
test('you cannot overspend, buy before prices exist, or replay past the latest close', () => {
  assert.throws(() => buy(game, spotify, 10001, SPOT), /Not enough/);
  assert.throws(() => buy({ ...game, startDate: '2025-09-01' }, spotify, 500, SPOT), /no price/);
  assert.equal(canAdvance({ ...game, day: 3 }, '2025-10-10'), true);
  assert.equal(canAdvance({ ...game, day: 4 }, '2025-10-10'), false);
});
test('games survive reopening; broken or old saves start fresh', () => {
  const values = new Map();
  const store = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const g = buy(game, spotify, 1000, SPOT);
  savePractice(store, g);
  assert.deepEqual(readPractice(store), g);
  values.set('hodlings-practice-v2', '{not json');
  assert.equal(readPractice(store).holdings.length, 0);
  values.set('hodlings-practice-v2', JSON.stringify({ ...g, cashCents: -5 }));
  assert.equal(readPractice(store).cashCents, START_CENTS);
});
test('money and percent format for beginners', () => {
  assert.equal(formatMoney(1042), '$10.42');
  assert.equal(formatMoney(-27), '−$0.27');
  assert.equal(formatPct(0.042), '▲ +4.2%');
  assert.equal(formatPct(-0.015), '▼ −1.5%');
});

test('a run has a known length and skipping ahead stops at the latest close', () => {
  assert.equal(weekdaysBetween('2025-10-06', '2025-10-13'), 5);
  assert.equal(weekdaysBetween('2025-10-10', '2025-10-10'), 0);
  assert.equal(totalDays(game, '2025-10-10'), 4);
  assert.equal(advanceBy(game, 5, '2025-10-10').day, 4, 'a week skip stops at the end');
  assert.equal(advanceBy({ ...game, day: 1 }, 2, '2025-10-10').day, 3);
  assert.equal(advanceBy({ ...game, day: 4 }, 5, '2025-10-10').day, 4);
});
test('the final report names best and worst picks with a fitting lesson', () => {
  const NFLX = [{ date: '2025-10-06', close: 100, adj: 100 }, { date: '2025-10-10', close: 80, adj: 80 }];
  let g = buy(buy(game, spotify, 1000, SPOT), { ticker: 'NFLX', company: 'Netflix' }, 1000, NFLX);
  g = advanceBy(g, 5, '2025-10-10'); // SPOT 400 -> 405.9 (+1.5%), NFLX 100 -> 80 (-20%)
  const report = finalReport(g, { SPOT, NFLX });
  assert.equal(report.best.ticker, 'SPOT');
  assert.equal(report.worst.ticker, 'NFLX');
  assert.ok(Math.abs(report.worst.changePct + 0.2) < 1e-9);
  assert.match(report.lesson, /Some picks went up while others fell/);
  assert.equal(finalReport(game, {}).best, undefined);
  assert.match(finalReport(game, {}).lesson, /didn't buy anything/);
  assert.match(finalReport(buy(game, spotify, 1000, SPOT), { SPOT }).lesson, /only one company/);
});

test('ending early counts what you sold, with the date you sold it', () => {
  let g = buy(game, spotify, 1000, SPOT);           // $10 at 400 on Oct 6
  g = sellAll(nextDay(g), 'SPOT', SPOT);              // sold Oct 7 at 410 -> $10.25
  assert.deepEqual(g.sold, [{ ticker: 'SPOT', company: 'Spotify Technology', investedCents: 1000, soldCents: 1025, date: '2025-10-07' }]);
  g = finishRun(g);
  assert.equal(g.finished, true);
  const report = finalReport(g, { SPOT });
  assert.equal(report.totalCents, 10025);
  assert.equal(report.best.soldOn, '2025-10-07');
  assert.ok(Math.abs(report.best.changePct - 0.025) < 1e-9);
  assert.match(report.lesson, /sold everything before the end/);
});
test('saves with sales and a finished flag survive reopening; bad sales are rejected', () => {
  const values = new Map();
  const store = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const g = finishRun(sellAll(nextDay(buy(game, spotify, 1000, SPOT)), 'SPOT', SPOT));
  savePractice(store, g);
  assert.deepEqual(readPractice(store), g);
  values.set('hodlings-practice-v2', JSON.stringify({ ...g, sold: [{ ticker: 'X' }] }));
  assert.equal(readPractice(store).sold, undefined);
});
