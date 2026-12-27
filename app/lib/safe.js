// What's safe to spend today: what's left of the pay period shared over the days until the next pay.
// Before the first period, the monthly total spread over weeks (resets Monday).
import { netExpenses, spendBudget, dayKey } from './money';
import { currentPeriod } from './period';

const DAY = 86400000;
const keyOf = (d) => dayKey(d.getFullYear(), d.getMonth() + 1, d.getDate());

// Today's limit: the one number the ring, widget, pushes and nightly close all judge today against.
export function todayLimit(s) {
  return Math.max(0, Math.round(s.today + s.safe));
}

// The span the limit covers: { start, end, limit, daysLeft }, with both dates included.
export function span(data, now) {
  const p = currentPeriod(data, now);
  if (p) return { period: p, start: p.start, end: p.late ? p.today : keyOf(new Date(new Date(p.next + 'T12:00:00').getTime() - DAY)), limit: p.budget, daysLeft: p.daysLeft };
  const today = new Date(now.y, now.m - 1, now.d);
  const elapsed = (today.getDay() + 6) % 7;
  const mon = new Date(today.getTime() - elapsed * DAY);
  return { period: null, start: keyOf(mon), end: keyOf(new Date(mon.getTime() + 6 * DAY)), limit: Math.round((spendBudget(data, now.y, now.m) * 12) / 52), daysLeft: 7 - elapsed };
}

export function safeToSpend(data, now) {
  const { period, start, end, limit, daysLeft } = span(data, now);
  const tk = dayKey(now.y, now.m, now.d);
  let before = 0, todaySpent = 0;
  netExpenses(data).forEach((t) => {
    const k = t.date.slice(0, 10);
    if (k >= start && k < tk) before += t.amount;
    if (k === tk) todaySpent += t.amount;
  });
  // Dated plans count in their span (from today on); a plan with no date counts until it's bought or removed.
  const plans = (data.plans || []).filter((p) => p.status === 'planned' && (!p.date || (p.date >= tk && p.date <= end)));
  const planned = plans.reduce((a, p) => a + p.amount, 0);
  const perDay = (limit - before - planned) / daysLeft;
  return {
    period, limit, word: period ? 'this period' : 'this week', before, today: todaySpent, planned, plans, daysLeft,
    safe: Math.round(perDay - todaySpent),
    left: Math.round(limit - before - todaySpent - planned),
    used: limit ? Math.min(1, (before + todaySpent) / limit) : 0
  };
}
