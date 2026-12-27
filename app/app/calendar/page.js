'use client';
import { useMemo, useState } from 'react';
import Shell, { Loading } from '../../components/Shell';
import Ring from '../../components/Ring';
import PlanSheet from '../../components/PlanSheet';
import useData from '../../components/useData';
import useToday from '../../components/useToday';
import { openTx, change } from '../../components/apply';
import { peso, MONTHS, netExpenses, dayKey, daysIn } from '../../lib/money';
import { periods, dayLimit, addDays, daysBetween, currentPeriod } from '../../lib/period';
import { safeToSpend } from '../../lib/safe';
import { detectBills } from '../../lib/bills';
import { upcomingEvents, eventBudget } from '../../lib/calendar';

const SOON = '#C38BFF';
const dateOf = (k) => new Date(k + 'T12:00:00');
const short = (k) => MONTHS[dateOf(k).getMonth()].slice(0, 3) + ' ' + dateOf(k).getDate();
const long = (k) => dateOf(k).toLocaleDateString('en-US', { weekday: 'short' }) + ', ' + short(k);
const time = (iso) => { const h = Number(iso.slice(11, 13)); return (h % 12 || 12) + ':' + iso.slice(14, 16) + (h < 12 ? 'am' : 'pm'); };

// What can be paged through, newest first: each pay period, then the months before the first one.
function framesOf(data, now) {
  const today = dayKey(now.y, now.m, now.d);
  const live = periods(data).filter((p) => p.live && p.start <= today);
  const out = live.map((p) => ({ key: p.start, start: p.start, end: p.closed ? addDays(p.next, -1) : p.next > today ? p.next : today, last: p.next, title: short(p.start) + ' to ' + short(p.next), pay: true })).reverse();
  const first = live[0] ? live[0].start : null;
  const oldest = (data.transactions || []).reduce((a, t) => (t.date < a ? t.date : a), today).slice(0, 7);
  let [y, m] = (first ? addDays(first, -1) : today).split('-').map(Number);
  for (let i = 0; i < 24 && dayKey(y, m, 1).slice(0, 7) >= oldest; i++) {
    const end = dayKey(y, m, daysIn(y, m));
    out.push({ key: y + '-' + m, start: dayKey(y, m, 1), end: first && end >= first ? addDays(first, -1) : end, title: MONTHS[m - 1] + (y !== now.y ? ' ' + y : ''), pay: false });
    m--; if (!m) { m = 12; y--; }
  }
  return out;
}

// One pay period at a time: what each day cost, when pay lands, and what's coming up.
export default function Calendar() {
  const { data, error } = useData();
  const now = useToday();
  const [back, setBack] = useState(0);
  const [pick, setPick] = useState('');
  const [sheet, setSheet] = useState(null); // { plan } or { preset }
  const [busy, setBusy] = useState('');
  const today = dayKey(now.y, now.m, now.d);
  const view = useMemo(() => {
    if (!data) return null;
    const spent = {}, soon = {};
    netExpenses(data).forEach((t) => { const k = t.date.slice(0, 10); (spent[k] = spent[k] || []).push(t); });
    const put = (k, x) => { (soon[k] = soon[k] || []).push(x); };
    (data.plans || []).filter((p) => p.status === 'planned' && p.date && p.date >= today).forEach((p) => put(p.date, { kind: 'plan', name: p.what, amount: p.amount, plan: p }));
    detectBills(data, now).bills.filter((b) => b.next >= today).forEach((b) => put(b.next, { kind: 'bill', name: b.name, amount: b.amount }));
    upcomingEvents(data).filter((e) => e.start.slice(0, 10) >= today).forEach((e) => put(e.start.slice(0, 10), { kind: 'event', name: e.title, amount: 0, event: e }));
    const cur = currentPeriod(data, now);
    const paid = new Set(periods(data).map((p) => p.start));
    return { frames: framesOf(data, now), spent, soon, paid, next: cur ? cur.next : null, undated: (data.plans || []).filter((p) => p.status === 'planned' && !p.date) };
  }, [data, now, today]);
  if (!data || !view) return <Shell><Loading error={error} /></Shell>;

  const { frames, spent, soon, paid, next, undated } = view;
  const at = Math.min(back, frames.length - 1), f = frames[at];
  const sum = (k) => (spent[k] || []).reduce((a, t) => a + t.amount, 0);
  const lead = (dateOf(f.start).getDay() + 6) % 7;
  const grid = addDays(f.start, -lead);
  const cells = Math.ceil((lead + daysBetween(f.start, f.end) + 1) / 7) * 7;
  const sel = pick && pick >= f.start && pick <= f.end ? pick : at === 0 ? today : '';
  const s = safeToSpend(data, now);
  const total = Object.keys(spent).filter((k) => k >= f.start && k <= f.end).reduce((a, k) => a + sum(k), 0);
  const sub = at === 0 && f.pay ? (s.left >= 0 ? peso(s.left) + ' left' : peso(-s.left) + ' over') + (s.planned > 0 ? ' after plans' : '') : peso(total) + ' spent';
  const items = sel ? soon[sel] || [] : [], rows = sel ? spent[sel] || [] : [];
  const coming = items.reduce((a, x) => a + x.amount, 0);
  const go = (n) => { setBack(Math.max(0, Math.min(frames.length - 1, at + n))); setPick(''); };
  const line = { width: '100%', minHeight: 44, border: 0, background: 'transparent', padding: 0, textAlign: 'left', cursor: 'pointer', fontSize: 15 };
  const name = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

  return (
    <Shell>
      <div className="row">
        <button className="iconbtn" onClick={() => go(1)} disabled={at >= frames.length - 1} aria-label="Earlier" style={{ opacity: at >= frames.length - 1 ? 0.35 : 1 }}>‹</button>
        <div style={{ textAlign: 'center' }}>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{f.title}</h1>
          <div className="small muted">{sub}</div>
        </div>
        <button className="iconbtn" onClick={() => go(-1)} disabled={at === 0} aria-label="Later" style={{ opacity: at === 0 ? 0.35 : 1 }}>›</button>
      </div>

      <div className="glass card" style={{ padding: '14px 8px', borderRadius: 26 }}>
        <div className="grid7" aria-hidden="true" style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: 'var(--muted)', paddingBottom: 8 }}>{'MTWTFSS'.split('').map((x, i) => <span key={i}>{x}</span>)}</div>
        <div className="grid7" style={{ rowGap: 6 }}>
          {Array.from({ length: cells }, (_, i) => {
            const k = addDays(grid, i), inside = k >= f.start && k <= f.end, future = k > today;
            const amt = sum(k), limit = k === today ? Math.max(1, s.today + s.safe) : dayLimit(data, k);
            const pay = inside && (paid.has(k) || k === next), dots = inside && (soon[k] || []).length > 0;
            const label = long(k) + (future ? '' : ', ' + peso(amt) + ' spent') + (pay ? ', payday' : '') + (dots ? ', ' + soon[k].map((x) => x.name).join(', ') : '');
            return (
              <button key={k} disabled={!inside} onClick={() => setPick(k)} aria-pressed={sel === k} aria-label={label} className="press"
                style={{ height: 60, padding: 0, border: 0, borderRadius: 16, cursor: inside ? 'pointer' : 'default', opacity: inside ? 1 : 0.25, background: sel === k ? 'rgba(255,255,255,0.18)' : 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                <span style={{ position: 'relative', width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {pay && <span aria-hidden="true" style={{ position: 'absolute', inset: 5, borderRadius: 14, background: 'var(--under)', opacity: k === next && k !== today && future ? 0.55 : 1 }} />}
                  <span style={{ position: 'absolute', inset: 0 }}><Ring size={38} r={16} width={4} pct={inside && !future ? amt / limit : 0} color={amt > limit ? 'var(--over)' : 'var(--under)'} track={k === today ? 'var(--ink)' : 'rgba(255,255,255,0.16)'} /></span>
                  <span style={{ position: 'relative', fontSize: 13, fontWeight: 800, color: pay ? 'var(--bg)' : undefined }}>{dateOf(k).getDate()}</span>
                </span>
                <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 3, background: dots ? SOON : 'transparent' }} />
              </button>
            );
          })}
        </div>
      </div>

      {sel && (
        <div key={sel} className="glass card strong rise" style={{ display: 'flex', flexDirection: 'column', gap: 6, borderRadius: 24 }}>
          <div className="row" style={{ fontSize: 14, fontWeight: 700 }}>
            <span>{long(sel)}</span>
            {coming > 0 ? <span style={{ color: SOON }}>{peso(coming)} coming up</span> : sel <= today ? <span>{peso(sum(sel))}</span> : null}
          </div>
          {rows.map((t, i) => <button key={'t' + i} className="row press" style={line} onClick={() => t.row && openTx(t)}><span style={name}>{t.merchant}</span><b style={{ color: t.amount < 0 ? 'var(--under)' : undefined }}>{t.amount < 0 ? '−' : ''}{peso(Math.abs(t.amount))}</b></button>)}
          {items.map((x, i) => {
            if (x.kind === 'plan') return <button key={i} className="row press" style={line} onClick={() => setSheet({ plan: x.plan })}><span style={name}>{x.name}</span><b>{peso(x.amount)}</b></button>;
            if (x.kind === 'bill') return <div key={i} className="row" style={{ minHeight: 44, fontSize: 15 }}><span style={name}>{x.name}</span><b>{peso(x.amount)}</b></div>;
            const b = eventBudget(data, x.event);
            return (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '6px 0' }}>
                <div><div style={{ ...name, fontSize: 15 }}>{x.name}{x.event.allDay ? '' : ' · ' + time(x.event.start)}</div><div className="small muted" style={name}>{b ? b.name + ' has ' + (b.left >= 0 ? peso(b.left) + ' left' : peso(-b.left) + ' over') : x.event.location}</div></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="chip on" style={{ flex: 1, minHeight: 44 }} onClick={() => setSheet({ preset: { what: x.name, date: sel } })}>Plan it</button>
                  <button className="chip" style={{ flex: 1, minHeight: 44 }} disabled={busy === x.event.id} onClick={async () => { setBusy(x.event.id); await change([{ op: 'event_dismiss', id: x.event.id }], x.name + ': not spending'); setBusy(''); }}>Not spending</button>
                </div>
              </div>
            );
          })}
          {!rows.length && !items.length && <div className="small muted" style={{ padding: '6px 0' }}>{sel < today ? 'No spend.' : sel === next ? 'Payday, if it lands on time.' : 'Nothing yet.'}</div>}
          {sel >= today && <button className="chip" style={{ minHeight: 48, borderStyle: 'dashed', marginTop: 4 }} onClick={() => setSheet({ preset: { date: sel } })}>+ Plan a purchase</button>}
        </div>
      )}

      {at === 0 && undated.length > 0 && (
        <div className="glass card" style={{ display: 'flex', flexDirection: 'column', gap: 4, borderRadius: 24 }}>
          <span className="small muted" style={{ fontWeight: 700 }}>No date yet</span>
          {undated.map((p) => <button key={p.id} className="row press" style={line} onClick={() => setSheet({ plan: p })}><span style={name}>{p.what}</span><b>{peso(p.amount)}</b></button>)}
        </div>
      )}

      <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'center', gap: 18, fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>
        {[[SOON, 'Coming up'], ['var(--under)', 'Payday']].map(([c, l]) => <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: c }} />{l}</span>)}
      </div>
      {sheet && <PlanSheet data={data} now={now} plan={sheet.plan} preset={sheet.preset} onClose={() => setSheet(null)} />}
    </Shell>
  );
}
