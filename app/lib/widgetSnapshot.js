// The figures the iPhone widgets show, saved as one settings row ('widget_snapshot').
// A Claude scheduled task reads only that row, so the widgets hold no key and match the app's own math.
import { loadData, setSetting } from './store';
import { select } from './db';
import { netExpenses, daysIn, dayKey } from './money';
import { safeToSpend, todayLimit, span } from './safe';
import { currentBudgets, paydays, addDays, daysBetween } from './period';
import { manila, round2 } from './core';

const r0 = (n) => Math.round(Number(n) || 0);

// The next 15th or 30th (the Friday before when it falls on a weekend), today included.
function upcomingPayday(today) {
  let [y, m] = today.split('-').map(Number);
  for (let i = 0; i < 3; i++) {
    for (const d of [15, Math.min(30, daysIn(y, m))]) {
      let k = dayKey(y, m, d);
      const dow = new Date(k + 'T00:00:00Z').getUTCDay();
      if (dow === 6) k = addDays(k, -1); else if (dow === 0) k = addDays(k, -2);
      if (k >= today) return k;
    }
    m++; if (m > 12) { m = 1; y++; }
  }
  return addDays(today, 15);
}

export async function widgetSnapshot(pre) {
  const data = pre || (await loadData(2));
  const stamp = manila(new Date());
  const today = stamp.slice(0, 10);
  const [y, m, d] = today.split('-').map(Number);
  const now = { y, m, d };

  // Today, judged against the same limit as the app's ring.
  const s = safeToSpend(data, now);
  const limit = todayLimit(s);
  const exp = netExpenses(data);
  const todays = exp.filter((t) => t.date.slice(0, 10) === today && t.amount > 0);
  const last = todays[todays.length - 1] || null;
  // The last few charges, newest first, for the spending widget's list.
  const recent = exp.filter((t) => t.amount > 0).slice(-4).reverse().map((t) => ({ merchant: t.merchant, amount: r0(t.amount), at: t.date.slice(0, 16).replace(' ', 'T') }));

  // The pay period, or the Monday to Sunday week before the first one.
  const sp = span(data, now);
  const days = daysBetween(sp.start, sp.end) + 1;
  const day = Math.min(days, daysBetween(sp.start, today) + 1);
  const daily = [];
  for (let k = sp.start; k <= today && daily.length < 31; k = addDays(k, 1)) daily.push(r0(exp.filter((t) => t.date.slice(0, 10) === k).reduce((a, t) => a + t.amount, 0)));
  const next = s.period ? s.period.next : upcomingPayday(today);
  const cb = currentBudgets(data, now);
  const cats = cb.groups.map((g) => ({ name: g.name, spent: r0(g.spent), budget: r0(g.budget), pct: g.budget ? Math.round((g.spent / g.budget) * 100) : 0 }))
    .map((c) => ({ ...c, hot: c.pct / 100 > cb.pace }))
    .sort((a, b) => b.pct - a.pct);

  // Net worth now, as the nightly snapshot counts it, against the day the last pay landed.
  const nw = data.netWorth;
  const total = nw.accounts.reduce((a, x) => a + x.php, 0) + (nw.wallets || []).reduce((a, w) => a + w.php, 0);
  const hist = nw.history || [];
  const pays = paydays(data);
  const payStart = s.period ? s.period.start : (pays[pays.length - 1] || {}).start;
  const base = payStart ? (hist.filter((h) => h.date <= payStart).pop() || hist.find((h) => h.date >= payStart)) : null;

  // IBKR at the last prices the app has.
  const hold = data.holdings || [];
  const stocks = hold.filter((h) => h.symbol !== 'CASH');
  // The IBKR account's as_of is the last positions sync (7 AM); holdings.updated_at doesn't move with prices.
  const synced = await select('accounts', 'select=as_of&name=eq.IBKR');

  return {
    at: new Date().toISOString(),
    today: { spent: r0(s.today), limit, left: limit - r0(s.today), last: last ? { merchant: last.merchant, amount: r0(last.amount) } : null },
    recent,
    period: {
      kind: s.period ? 'pay period' : 'week', start: sp.start, spent: r0(s.before + s.today), budget: r0(s.limit), day, days,
      payday: next, daysToPayday: Math.max(0, daysBetween(today, next)), pace: round2(day / days), daily, cats
    },
    networth: { total: r0(total), sincePayday: base ? r0(total - base.total) : null, paydayDate: payStart || null, series: hist.slice(-40).map((h) => r0(h.total)) },
    ibkr: {
      usd: round2(hold.reduce((a, h) => a + h.usd, 0)),
      changeToday: round2(stocks.reduce((a, h) => a + h.qty * (h.price - h.prev), 0)),
      syncedAt: synced[0] ? synced[0].as_of : null,
      holdings: stocks.map((h) => ({ sym: h.symbol, usd: round2(h.usd), pct: h.prev ? round2((h.price / h.prev - 1) * 100) : 0 }))
        .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))
    }
  };
}

export async function saveWidgetSnapshot(pre) {
  const snap = await widgetSnapshot(pre);
  await setSetting('widget_snapshot', snap);
  return snap;
}
