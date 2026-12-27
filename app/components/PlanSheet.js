'use client';
import { useState } from 'react';
import { peso } from '../lib/money';
import { safeToSpend, span } from '../lib/safe';
import { change } from './apply';
import { Sheet } from './TxSheet';

const keyOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const num = (s) => Math.max(0, Math.round(Number(String(s).replace(/[^\d.]/g, '')) || 0));

// Today and the last day the current limit covers, as YYYY-MM-DD.
function spanOf(data, now) {
  const s = span(data, now);
  return [keyOf(new Date(now.y, now.m - 1, now.d)), s.end, s.period ? 'period' : 'week'];
}

// Add or change a planned purchase, with what it does to today's limit.
export default function PlanSheet({ data, now, plan, preset, onClose }) {
  const [today, sun, unit] = spanOf(data, now);
  const tmr = keyOf(new Date(now.y, now.m - 1, now.d + 1));
  const [what, setWhat] = useState(plan ? plan.what : (preset && preset.what) || '');
  const [amt, setAmt] = useState(plan ? String(plan.amount) : '');
  const [date, setDate] = useState(plan ? plan.date || '' : (preset && preset.date) || '');
  const [picking, setPicking] = useState(!!date && date !== today && date !== tmr);
  const [busy, setBusy] = useState(false);
  const v = num(amt);
  // Safe to spend today with this plan as edited, versus without it.
  const others = (data.plans || []).filter((p) => !plan || p.id !== plan.id);
  const after = safeToSpend({ ...data, plans: v > 0 && what.trim() ? others.concat({ id: 'x', what, amount: v, date, status: 'planned' }) : others }, now).safe;
  const before = safeToSpend(data, now).safe;
  const run = async (ops, text) => { setBusy(true); const r = await change(ops, text); setBusy(false); if (r.ok) onClose(); };
  const save = () => plan
    ? run([{ op: 'edit_plan', id: plan.id, what: what.trim(), amount: v, date: date || 'none' }], what.trim() + ' updated')
    : run([{ op: 'add_plan', what: what.trim(), amount: v, date: date || undefined }], what.trim() + ' planned · ' + peso(v));
  const chip = (label, on, fn) => <button className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={fn}>{label}</button>;
  return (
    <Sheet title={plan ? 'Plan' : 'New plan'} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label htmlFor="pl-what" className="small muted" style={{ fontWeight: 700 }}>What</label>
        <input id="pl-what" className="input" style={{ minHeight: 48, fontSize: 16 }} value={what} onChange={(e) => setWhat(e.target.value)} placeholder="Haircut" />
      </div>
      <div className="row">
        <label htmlFor="pl-amt" className="small muted" style={{ fontWeight: 700 }}>Amount</label>
        <input id="pl-amt" inputMode="numeric" value={amt === '' ? '' : '₱' + v.toLocaleString('en-US')} placeholder="₱0" onChange={(e) => setAmt(e.target.value)} style={{ width: 170, border: 0, background: 'transparent', color: 'var(--ink)', textAlign: 'right', fontSize: 34, fontWeight: 800, fontFamily: 'inherit' }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="small muted" style={{ fontWeight: 700 }}>When</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {chip('No date', !date, () => { setDate(''); setPicking(false); })}
          {chip('Today', date === today, () => { setDate(today); setPicking(false); })}
          {chip('Tomorrow', date === tmr, () => { setDate(tmr); setPicking(false); })}
          {chip('Pick a date', picking, () => setPicking(true))}
        </div>
        {picking && <input type="date" aria-label="Date" className="input" style={{ minHeight: 48, fontSize: 16 }} value={date} min={today} onChange={(e) => setDate(e.target.value)} />}
        {date && date > sun && <span className="small muted">Counts from that {unit}.</span>}
      </div>
      <div className="row" style={{ padding: '12px 14px', borderRadius: 16, background: 'rgba(195,139,255,0.12)' }}>
        <span className="small" style={{ color: '#D3D7E0' }}>Safe to spend today</span>
        <b style={{ fontSize: 15 }}>{after === before ? peso(after) : peso(before) + ' → ' + peso(after)}</b>
      </div>
      <button className="btn" disabled={busy || !what.trim() || !v} onClick={save} style={{ minHeight: 54, background: 'var(--under)', color: '#08281A', fontWeight: 800 }}>Save</button>
      {plan && (
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="chip" style={{ flex: 1, minHeight: 48 }} disabled={busy} onClick={() => run([{ op: 'plan_done', id: plan.id }], plan.what + ' bought')}>Bought it</button>
          <button className="chip" style={{ flex: 1, minHeight: 48, color: 'var(--over)' }} disabled={busy} onClick={() => run([{ op: 'remove_plan', id: plan.id }], plan.what + ' removed')}>Remove</button>
        </div>
      )}
    </Sheet>
  );
}
