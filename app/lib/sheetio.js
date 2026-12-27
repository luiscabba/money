// The Google Sheet's read-only copy of the database.
import { select } from './db';
import { manila, manilaDay } from './core';

/* ---------- mirror: database → sheet ---------- */

const cell = (d) => (d ? manila(d).slice(0, 16) : '');

export async function exportTabs(since) {
  const now = new Date().toISOString();
  const filter = since ? '&updated_at=gt.' + encodeURIComponent(since) : '';
  const tx = (await select('transactions', 'select=*' + filter + '&order=n'))
    .map((r) => [Number(r.n), cell(r.ts), r.type, Number(r.amount), r.merchant, r.category, r.source, r.ref, r.review ? 'yes' : '', r.note]);
  const out = { now, transactions: tx, maxRow: 0 };
  const last = await select('transactions', 'select=n&order=n.desc&limit=1');
  out.maxRow = last[0] ? Number(last[0].n) : 1;
  if (since) return out;
  const t = {};
  t.Rules = [['Merchant contains', 'Category', 'Added by'], ...(await select('rules', 'select=*&order=id')).map((r) => [r.pattern, r.category, r.added_by])];
  t.Budgets = [['Budget', 'Monthly (PHP)', 'Includes'], ...(await select('budgets', 'select=*&order=sort')).map((b) => [b.name, Number(b.monthly), b.includes.join(', ')])];
  t.Owed = [['ID', 'Who', 'Amount', 'For', 'Created', 'Status', 'Settled', 'Match row'], ...(await select('owed', 'select=*&order=created_at')).map((o) => [o.id, o.who, Number(o.amount), o.purpose, cell(o.created_at), o.status, cell(o.settled_at), o.match_row || ''])];
  t.Plans = [['ID', 'What', 'Amount', 'Date', 'Status', 'Created'], ...(await select('plans', 'select=*&order=created_at')).map((p) => [p.id, p.what, Number(p.amount), p.due || '', p.status, cell(p.created_at)])];
  t.Gaps = [['ID', 'Found', 'Account', 'Amount', 'From', 'To', 'Status'], ...(await select('gaps', 'select=*&order=found_at')).map((g) => [g.id, cell(g.found_at), g.account, Number(g.amount), cell(g.from_ts), cell(g.to_ts), g.status])];
  t.Balances = [['Time', 'Account', 'Balance', 'Note'], ...(await select('balances', 'select=*&order=at')).map((b) => [cell(b.at), b.account, Number(b.balance), b.note])];
  t['Invest History'] = [['Date', 'Value (USD)', 'Cost (USD)', 'USD/PHP', 'Deposited (USD)'], ...(await select('invest_history', 'select=*&order=date')).map((r) => [r.date, r.value_usd ?? '', r.cost_usd ?? '', r.usd_php ?? '', r.deposited_usd ?? ''])];
  const nh = await select('networth_history', 'select=*&order=date');
  const cols = ['Maya', 'GoTyme', 'BPI', 'GCash', 'IBKR (PHP)'];
  nh.forEach((r) => Object.keys(r.accounts || {}).forEach((k) => { if (cols.indexOf(k) < 0) cols.push(k); }));
  t['Net Worth History'] = [['Date', ...cols, 'Total (PHP)', 'USD/PHP'], ...nh.map((r) => [r.date, ...cols.map((c) => (r.accounts || {})[c] ?? ''), r.total_php ?? '', r.usd_php ?? ''])];
  t.Devices = [['Endpoint', 'Subscription JSON', 'Added'], ...(await select('devices', 'select=*&order=added_at')).map((d) => [d.endpoint, JSON.stringify(d.subscription), cell(d.added_at)])];
  t.Names = [['Merchant', 'Nickname'], ...(await select('names', 'select=*&order=merchant')).map((n) => [n.merchant, n.nickname])];
  t.Notes = [['ID', 'Note', 'Added'], ...(await select('notes', 'select=*&order=added_at')).map((n) => [n.id, n.note, cell(n.added_at)])];
  t['Inbox Log'] = [['Message ID', 'Processed at', 'Result'], ...(await select('inbox_log', 'select=*&order=processed_at.desc&limit=1000')).reverse().map((l) => [l.message_id, cell(l.processed_at), l.result])];
  out.tabs = t;
  // Written cell by cell so the sheet's own formulas (PHP values, live prices) stay.
  out.accounts = (await select('accounts', 'select=*&order=sort')).map((a) => [a.name, Number(a.balance), a.as_of ? manilaDay(a.as_of) : '', a.updated_by]);
  out.holdings = (await select('holdings', 'select=*&order=symbol')).map((h) => [h.symbol, h.sleeve, Number(h.quantity), Number(h.avg_cost) || 0, h.quote, Number(h.mark) || Number(h.price) || Number(h.avg_cost) || 0]);
  return out;
}
