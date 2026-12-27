// Pay periods: the budget runs from the day the salary lands to the day before the next one. Pure, shared by the
// screens, Moni, the widget and the pushes. Every limit in the app comes from here once the first period has begun.
import { netExpenses, spendBudget, totalBudget, daysIn, dayKey } from './money';

// The first salary on or after this date starts the first period. Until then the weekly limit stands.
export const PAY_FROM = '2026-12-28';
const PAY_MIN = 10000; // interest and small credits from the bank aren't pay
const EXTRA_DAYS = 7; // money from the employer this soon after payday (13th month, a bonus) joins the same period

const utc = (k) => new Date(k + 'T00:00:00Z');
const keyOf = (d) => d.toISOString().slice(0, 10);
export const addDays = (k, n) => keyOf(new Date(utc(k).getTime() + n * 86400000));
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);

export function isSalary(t) {
  const who = String(t.raw || t.merchant || '');
  return t.type === 'Income' && t.amount >= PAY_MIN && (/^gotyme bank corp/i.test(who) || (/^Own account \(GoTyme\)/i.test(who) && /^GoTyme/i.test(t.source || '')));
}

// Paydays fall on the 15th and 30th, or the Friday before when that's a weekend.
export function nextPayday(start) {
  let [y, m] = start.split('-').map(Number);
  for (let i = 0; i < 4; i++) {
    for (const d of [15, Math.min(30, daysIn(y, m))]) {
      let k = dayKey(y, m, d);
      const dow = utc(k).getUTCDay();
      if (dow === 6) k = addDays(k, -1); else if (dow === 0) k = addDays(k, -2);
      if (daysBetween(start, k) >= 8) return k;
    }
    m++; if (m > 12) { m = 1; y++; }
  }
  return addDays(start, 15);
}

// Every payday on record, oldest first: [{ start, pay, rows }].
export function paydays(data) {
  const skip = new Set(((data.payPeriods || {}).skip || []).map(Number));
  const out = [];
  (data.transactions || []).filter((t) => isSalary(t) && !skip.has(Number(t.row))).sort((a, b) => (a.date < b.date ? -1 : 1)).forEach((t) => {
    const k = t.date.slice(0, 10), last = out[out.length - 1];
    if (last && daysBetween(last.start, k) < EXTRA_DAYS) { last.pay += t.amount; last.rows.push(t.row); }
    else out.push({ start: k, pay: t.amount, rows: [t.row] });
  });
  return out;
}

const cache = new WeakMap();
// Periods with their budget and spending. `next` is the next payday: real once it came, expected for the last one.
export function periods(data) {
  if (cache.has(data)) return cache.get(data);
  const from = (data.payPeriods || {}).from || PAY_FROM;
  const all = paydays(data);
  const list = all.map((p, i) => {
    const real = all[i + 1] ? all[i + 1].start : null;
    const next = real || nextPayday(p.start);
    const [y, m] = p.start.split('-').map(Number);
    const spent = netExpenses(data).reduce((a, t) => { const k = t.date.slice(0, 10); return k >= p.start && (!real || k < real) ? a + t.amount : a; }, 0);
    return { ...p, next, closed: !!real, live: p.start >= from, days: Math.max(1, daysBetween(p.start, next)), budget: Math.round(spendBudget(data, y, m) / 2), spent };
  });
  // Each period starts fresh. What the last one left unspent goes to Not assigned; going over comes out of the same pay.
  list.forEach((p, i) => {
    const prev = list[i - 1];
    p.leftover = prev && prev.live ? Math.max(0, Math.round(prev.budget - prev.spent)) : 0;
    p.unassigned = Math.round(p.pay - Math.max(p.budget, p.spent) + p.leftover);
    p.prev = prev || null;
  });
  cache.set(data, list);
  return list;
}

// The period today falls in, or null before the first one.
export function currentPeriod(data, now) {
  const today = dayKey(now.y, now.m, now.d);
  const p = periods(data).filter((x) => x.live && x.start <= today).pop();
  if (!p) return null;
  const late = today >= p.next;
  const day = daysBetween(p.start, today) + 1;
  return { ...p, today, day, late, days: Math.max(p.days, day), daysLeft: late ? 1 : daysBetween(today, p.next), seen: (data.payPeriods || {}).seen === Number(p.rows[0]) };
}

// A normal day's share on a given date: the pay period's when it's in one, the month's before that.
export function dayLimit(data, key) {
  const p = periods(data).filter((x) => x.live && x.start <= key).pop();
  if (p) return Math.max(1, Math.round(p.budget / Math.max(p.days, 1)));
  const [y, m] = key.split('-').map(Number);
  return Math.max(1, Math.round(spendBudget(data, y, m) / daysIn(y, m)));
}

// Budgets for what's being counted now: half of each month's amount in a pay period, the whole month otherwise.
export function currentBudgets(data, now) {
  const p = currentPeriod(data, now);
  const prefix = dayKey(now.y, now.m, 1).slice(0, 8);
  const tx = netExpenses(data).filter((t) => (p ? t.date.slice(0, 10) >= p.start && t.date.slice(0, 10) <= p.today : t.date.startsWith(prefix)));
  const groups = (data.budgets || []).map((b) => {
    const items = tx.filter((t) => b.includes.indexOf(t.category) >= 0);
    return { ...b, monthly: b.budget, budget: p ? Math.round(b.budget / 2) : b.budget, items, spent: items.reduce((a, t) => a + t.amount, 0) };
  });
  const spent = tx.reduce((a, t) => a + t.amount, 0);
  const total = p ? Math.round(totalBudget(data) / 2) : totalBudget(data);
  const limit = p ? p.budget : spendBudget(data, now.y, now.m);
  const day = p ? p.day : now.d, days = p ? p.days : daysIn(now.y, now.m);
  return { period: p, groups, spent, total, limit, left: limit - spent, day, days, pace: day / days };
}
