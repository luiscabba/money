'use client';
import useToday from '../components/useToday';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Shell, { Loading } from '../components/Shell';
import Ring from '../components/Ring';
import useData from '../components/useData';
import CountUp from '../components/CountUp';
import TrendPanel from '../components/TrendPanel';
import MonthCalendar from '../components/MonthCalendar';
import ComingUp from '../components/ComingUp';
import GapCard from '../components/GapCard';
import { enablePush } from '../components/SW';
import Owed from '../components/Owed';
import { dayLimit } from '../lib/period';
import { change, openTx, openAdd, askMoney } from '../components/apply';
import { peso, MONTHS, WEEKDAYS, manilaNow, netExpenses, needsReview, dayKey, sum, monthSpent, totalBudget, pad } from '../lib/money';
import { safeToSpend } from '../lib/safe';
import { earnedIn } from '../lib/flow';
import { weekTrend, monthTrend } from '../lib/trends';

const DAY = 86400000;
const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const labelOf = (k) => { const d = new Date(k + 'T12:00:00'); return SHORT[(d.getDay() + 6) % 7] + ', ' + MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate(); };

export default function Today() {
  const { data, error, at, offline } = useData();
  const [closedSeen, setClosedSeen] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => { const id = setInterval(() => setTick((x) => x + 1), 30000); return () => clearInterval(id); }, []);
  const now = useToday();
  const [pick, setPick] = useState(null); // 'YYYY-MM-DD' or null for Recent
  const [panel, setPanel] = useState(null); // 'trend' | 'month' | null
  const [pushMsg, setPushMsg] = useState('');
  const [pushNeeded, setPushNeeded] = useState(false);
  useEffect(() => {
    let saved = null;
    try { saved = localStorage.getItem('pushSaved'); } catch (e) {}
    setPushNeeded(typeof Notification === 'undefined' || Notification.permission !== 'granted' || !saved);
    try { setClosedSeen(localStorage.getItem('monthClose') === now.y + '-' + now.m); } catch (e) { setClosedSeen(false); }
  }, [now]);

  if (!data) return <Shell><Loading error={error} /></Shell>;

  const s = safeToSpend(data, now);
  const ok = s.safe >= 0;
  const p = s.period;
  const review = needsReview(data).length;
  const gaps = data.gaps || [];
  const exp = netExpenses(data);
  const byKey = {};
  exp.forEach((t) => { const k = t.date.slice(0, 10); (byKey[k] = byKey[k] || []).push(t); });
  const today = new Date(now.y, now.m - 1, now.d);
  const mon = new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon.getTime() + i * DAY);
    const k = dayKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return { k, l: 'MTWTFSS'[i], future: d > today, spent: sum(byKey[k] || []), today: d.getTime() === today.getTime() };
  });
  // Past days are judged against a normal day's share; today against the same rolling share as the ring.
  const share = (d) => (d.today ? Math.max(1, s.today + s.safe) : dayLimit(data, d.k));
  // The pay period day by day, for the bars.
  const dayAt = (k) => { const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d, 12); };
  const short = (k) => { const d = dayAt(k); return MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate(); };
  const bars = p ? Array.from({ length: p.days }, (_, i) => {
    const d = new Date(dayAt(p.start).getTime() + i * DAY), k = dayKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return { k, spent: sum(byKey[k] || []), today: k === p.today, future: k > p.today };
  }) : [];
  const top = Math.max(1, ...bars.map((b) => b.spent), p ? dayLimit(data, p.today) : 0);
  const w = weekTrend(data, now), m = monthTrend(data, now);
  const recent = exp.filter((t) => t.amount > 0).slice(-6).reverse();
  const pickedItems = pick ? (byKey[pick] || []) : [];
  const ago = !at ? 'Saved copy' : (() => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'Updated just now' : 'Updated ' + m + ' min ago'; })();
  // First three days of a month: how last month closed.
  let close = null;
  if (!p && now.d <= 3 && !closedSeen) {
    const lm = new Date(now.y, now.m - 2, 1), ly = lm.getFullYear(), lmo = lm.getMonth() + 1;
    const spent = monthSpent(data, ly, lmo), budget = totalBudget(data);
    const pre = ly + '-' + pad(lmo) + '-';
    const income = earnedIn(data, pre);
    const byCat = {};
    netExpenses(data).filter((t) => t.date.startsWith(pre)).forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
    close = { name: MONTHS[lmo - 1], spent, budget, kept: income ? Math.round(((income - spent) / income) * 100) : null, top };
  }
  const dismissClose = () => { setClosedSeen(true); try { localStorage.setItem('monthClose', now.y + '-' + now.m); } catch (e) {} };

  const askPush = async () => {
    const r = await enablePush();
    setPushMsg(r === 'ok' ? 'Notifications on. A test is on its way.' : r);
    if (r === 'ok') setPushNeeded(false);
  };
  const toggle = (p) => setPanel(panel === p ? null : p);

  return (
    <Shell>
      <div className="row">
        <div style={{ minWidth: 0 }}>
          <div className="small muted">{WEEKDAYS[(today.getDay() + 6) % 7]}, {MONTHS[now.m - 1].slice(0, 3)} {now.d}</div>
          <h1 className="h1">Today</h1>
          <div style={{ fontSize: 11, whiteSpace: 'nowrap', color: offline ? 'var(--ahead)' : '#8A93A6' }} data-tick={tick}>{offline ? 'Offline · ' + ago.replace('Updated', 'last updated') : ago}</div>
        </div>
        <div className="row" style={{ gap: 6, flexShrink: 0 }}>
          {review > 0 && <Link href="/review" className="chip warn" style={{ whiteSpace: 'nowrap', padding: '0 12px' }}>{review} to review</Link>}
          <Link href="/search" className="iconbtn" aria-label="Search transactions">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          </Link>
          <button className="iconbtn" onClick={openAdd} aria-label="Add a payment" style={{ background: 'var(--ink)', color: 'var(--bg)', borderColor: 'var(--ink)', fontSize: 22, fontWeight: 800 }}>+</button>
          {pushNeeded && (
            <button className="iconbtn" onClick={askPush} aria-label="Turn on notifications">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
            </button>
          )}
        </div>
      </div>
      {pushMsg && <div className="small" style={{ color: 'var(--under)' }}>{pushMsg}</div>}

      {close && (
        <div className="glass card strong" style={{ display: 'flex', flexDirection: 'column', gap: 6, borderRadius: 22 }}>
          <div className="row"><b>{close.name} closed</b><button className="chip" style={{ minHeight: 44, padding: '0 14px', fontSize: 12 }} onClick={dismissClose}>Got it</button></div>
          <div style={{ fontSize: 24, fontWeight: 800, color: close.spent > close.budget ? 'var(--over)' : 'var(--under)' }}>{peso(close.spent)} <span className="small muted" style={{ fontWeight: 600 }}>of {peso(close.budget)}</span></div>
          <div className="small muted">{close.spent > close.budget ? peso(close.spent - close.budget) + ' over budget' : peso(close.budget - close.spent) + ' under budget'}{close.kept !== null ? ' · kept ' + close.kept + '% of income' : ''}{close.top ? ' · most on ' + close.top[0] + ' (' + peso(close.top[1]) + ')' : ''}</div>
        </div>
      )}

      {data.intake && data.intake.failed > 0 && (
        <div className="glass card small" role="status" style={{ borderRadius: 18, color: 'var(--ahead)' }}>{data.intake.failed} {data.intake.failed === 1 ? 'message' : 'messages'} not read since {labelOf(data.intake.since).slice(5)}. Spending and balances are incomplete.</div>
      )}

      {gaps.map((g) => <GapCard key={g.id} g={g} owed={data.owed} />)}

      {p && !p.seen && (
        <div className="rise" style={{ display: 'flex', flexDirection: 'column', gap: 16, borderRadius: 28, border: '1px solid rgba(61,220,151,0.5)', background: 'rgba(61,220,151,0.13)', padding: 20 }}>
          <div className="row" style={{ fontSize: 13, fontWeight: 700, color: '#A9F0CF' }}><span>Payday</span><span>GoTyme · {short(p.start)}</span></div>
          <div style={{ fontSize: 44, lineHeight: 1, fontWeight: 800 }}>+{peso(p.pay)}</div>
          <div aria-hidden="true" style={{ display: 'flex', height: 14, gap: 3 }}>
            <div className="grow" style={{ flex: p.budget, borderRadius: 7, background: 'var(--under)', transformOrigin: 'left' }} />
            <div style={{ flex: Math.max(0, p.unassigned), borderRadius: 7, background: 'rgba(255,255,255,0.22)' }} />
          </div>
          <div className="row">
            <div><div className="small" style={{ color: '#C9D0DB' }}>To spend</div><div style={{ fontSize: 20, fontWeight: 800 }}>{peso(p.budget)}</div></div>
            <div style={{ textAlign: 'right' }}><div className="small" style={{ color: '#C9D0DB' }}>Not assigned</div><div style={{ fontSize: 20, fontWeight: 800 }}>{peso(p.unassigned)}</div></div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="chip on" style={{ flex: 1, minHeight: 48, fontSize: 15 }} onClick={() => change([{ op: 'pay_seen', row: p.rows[0] }], 'New period started')}>Got it</button>
            <button className="chip" style={{ flex: 1, minHeight: 48, fontSize: 15, background: 'transparent' }} onClick={() => change([{ op: 'pay_not', row: p.rows[0] }], 'Not counted as payday')}>Not my pay</button>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'center', padding: '6px 0 2px' }}>
        {/* One state for the ring and the number: orange as soon as today is over its share. */}
        <Ring size={210} r={52} width={12} pct={s.used} color={!ok || s.used >= 1 ? 'var(--over)' : 'var(--under)'} burst={ok} label={peso(s.before + s.today) + ' of ' + peso(s.limit) + ' used ' + s.word}>
          <div className="small muted">{ok ? 'Safe to spend' : 'Over today'}</div>
          <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.05, color: ok ? undefined : 'var(--over)' }}>{ok ? <CountUp value={s.safe} format={peso} /> : peso(-s.safe)}</div>
          <div className="small muted">{p ? (p.late ? 'Pay is due' : p.daysLeft + (p.daysLeft === 1 ? ' day' : ' days') + ' to payday') : s.left >= 0 ? peso(s.left) + ' left this week' : peso(-s.left) + ' over this week'}</div>
        </Ring>
      </div>
      {s.planned > 0 && <button onClick={() => { const el = document.getElementById('coming-up'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} style={{ alignSelf: 'center', marginTop: -6, minHeight: 36, border: 0, background: 'transparent', color: '#C38BFF', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{peso(s.planned)} planned ›</button>}

      {p ? <>
      <div className="glass" style={{ borderRadius: 22, padding: '14px 16px 10px' }}>
        <div style={{ display: 'flex', gap: 4, height: 72 }}>
          {bars.map((b) => (
            <button key={b.k} disabled={b.future} onClick={() => setPick(pick === b.k ? null : b.k)} aria-pressed={pick === b.k} aria-label={labelOf(b.k) + (b.future ? '' : ', ' + peso(b.spent))}
              style={{ flex: 1, minWidth: 0, height: '100%', padding: 0, border: 0, background: 'transparent', display: 'flex', alignItems: 'flex-end', cursor: b.future ? 'default' : 'pointer' }}>
              <span className="growy" style={{ display: 'block', width: '100%', height: b.future ? 8 : Math.max(8, Math.round((Math.max(0, b.spent) / top) * 68)), borderRadius: 5, outline: pick === b.k ? '2px solid var(--ink)' : 'none', background: b.future ? 'rgba(255,255,255,0.16)' : b.today && !b.spent ? 'var(--ink)' : b.spent > share(b) ? 'var(--over)' : 'var(--under)' }} />
            </button>
          ))}
        </div>
        <div className="row" style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}><span>{short(p.start)}</span><span>{p.late ? 'Pay due ' : ''}{short(p.next)}</span></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        <Link href="/budgets" className="glass press" style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '12px 14px', borderRadius: 20, textDecoration: 'none' }}>
          <span className="small muted">{s.left < 0 ? 'Over this period' : 'Left this period'}</span>
          <b style={{ fontSize: 20, color: s.left < 0 ? 'var(--over)' : undefined }}>{peso(Math.abs(s.left))}</b>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>of {peso(s.limit)}</span>
        </Link>
        <div className="glass" style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '12px 14px', borderRadius: 20 }}>
          <span className="small muted">Not assigned</span>
          <b style={{ fontSize: 20, color: p.unassigned < 0 ? 'var(--over)' : undefined }}>{p.unassigned < 0 ? '−' : ''}{peso(Math.abs(p.unassigned))}</b>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>{p.leftover ? peso(p.leftover) + ' from last period' : 'of ' + peso(p.pay) + ' pay'}</span>
        </div>
      </div>
      </> : <>
      <div className="glass" style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 6px', borderRadius: 22 }}>
        {week.map((d, i) => (
          <button key={d.k} disabled={d.future} onClick={() => setPick(pick === d.k ? null : d.k)} aria-label={labelOf(d.k) + (d.future ? '' : ', ' + peso(d.spent))} aria-pressed={pick === d.k}
            className="press" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '4px 5px', borderRadius: 14, border: 0, cursor: d.future ? 'default' : 'pointer', background: pick === d.k ? 'rgba(255,255,255,0.18)' : d.today ? 'rgba(255,255,255,0.08)' : 'transparent' }}>
            <Ring size={36} delay={i * 0.05} pct={d.spent / share(d)} full={!d.future && d.spent === 0} color={d.spent > share(d) ? 'var(--over)' : 'var(--under)'} track={d.future ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.14)'} />
            <span style={{ fontSize: 11, fontWeight: 700, color: d.future ? 'var(--dim)' : 'var(--muted)' }}>{d.l}</span>
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        {[['This week', w.cur, w.prev, 'last week'], [MONTHS[now.m - 1], m.cur, m.prev, m.prevName]].map(([label, cur, prev, than]) => {
          const d = Math.round(cur - prev);
          return (
            <button key={label} onClick={() => toggle('trend')} aria-expanded={panel === 'trend'} className="glass press" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: '12px 14px', borderRadius: 20, textAlign: 'left', cursor: 'pointer' }}>
              <span className="small muted">{label}</span>
              <b style={{ fontSize: 20 }}>{peso(cur)}</b>
              <span style={{ fontSize: 12, fontWeight: 700, color: !prev ? 'var(--muted)' : d > 0 ? 'var(--over)' : 'var(--under)' }}>{!prev ? 'Nothing to compare yet' : d === 0 ? 'Same as ' + than : peso(Math.abs(d)) + (d > 0 ? ' more than ' : ' less than ') + than}</span>
            </button>
          );
        })}
      </div>
      </>}
      <div className="row" style={{ justifyContent: 'flex-end', padding: '0 4px', marginTop: -4 }}>
        <button onClick={() => toggle('month')} aria-expanded={panel === 'month'} style={{ minHeight: 36, border: 0, background: 'transparent', padding: 0, cursor: 'pointer', color: 'var(--muted)', fontSize: 13 }}>{panel === 'month' ? 'Hide' : 'Calendar ›'}</button>
      </div>
      {panel === 'trend' && <TrendPanel data={data} now={now} />}
      {panel === 'month' && <MonthCalendar data={data} now={now} picked={pick && (Number(pick.slice(0, 4)) + '-' + Number(pick.slice(5, 7)) + '-' + Number(pick.slice(8, 10)))} onPick={(y, mo, d) => setPick(dayKey(y, mo, d))} />}

      <ComingUp data={data} now={now} />
      {(data.owed || []).some((o) => o.status === 'open') && <Owed data={data} />}

      <div key={pick || 'recent'} className="glass card strong rise" style={{ display: 'flex', flexDirection: 'column', gap: 9, borderRadius: 24 }}>
        <div className="row">
          <span className="small" style={{ fontWeight: 700, color: 'var(--muted)' }}>{pick ? labelOf(pick) + ' · ' + peso(sum(pickedItems)) : 'Recent'}</span>
          {pick && <button className="chip" style={{ minHeight: 32, padding: '0 12px', fontSize: 12 }} onClick={() => setPick(null)}>Recent</button>}
        </div>
        {pick && pickedItems.length === 0 && <div className="small muted">No spend.</div>}
        {(pick ? pickedItems : recent).map((t, i) => (
          <button key={i} className="row press" onClick={() => t.row && openTx(t)} style={{ fontSize: 14, width: '100%', border: 0, background: 'transparent', padding: '2px 0', textAlign: 'left', cursor: 'pointer' }}>
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.merchant} <span className="muted small">· {pick ? t.category : labelOf(t.date.slice(0, 10)).slice(0, 3) + ' ' + t.date.slice(8, 10)}</span></span>
            <span style={{ fontWeight: 700, color: t.amount < 0 ? 'var(--under)' : undefined }}>{t.amount < 0 ? '−' + peso(-t.amount) : peso(t.amount)}</span>
          </button>
        ))}
      </div>
    </Shell>
  );
}
