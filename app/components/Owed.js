'use client';
import { useState } from 'react';
import { peso } from '../lib/money';
import { change } from './apply';

// An incoming payment that looks like the repayment: same amount, after the IOU, from someone whose name matches.
function matchFor(o, data) {
  const first = String(o.who).toLowerCase().split(' ')[0];
  const used = new Set((data.owed || []).map((x) => x.matchRow).filter(Boolean));
  return (data.transactions || []).find((t) => (t.type === 'Income' || t.type === 'Transfer In') && !used.has(t.row) &&
    Math.abs(t.amount - o.amount) < 0.01 && t.date.slice(0, 10) >= o.created && String(t.merchant).toLowerCase().includes(first)) || null;
}

// Open IOUs on Today, only while there are any. New ones are told to Moni.
export default function Owed({ data }) {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const all = data.owed || [];
  const open = all.filter((o) => o.status === 'open');
  const total = open.reduce((a, o) => a + o.amount, 0);
  const settle = async (o, row) => {
    setBusy(o.id); setErr('');
    const r = await change([{ op: 'settle_owed', id: o.id, row: row || undefined }], o.who + ' paid back');
    setBusy(''); if (!r.ok) setErr(r.error);
  };
  return (
    <div className="glass card strong rise" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderRadius: 24 }}>
      <div className="row small" style={{ fontWeight: 700, color: 'var(--muted)' }}><span>Owed to you</span><span>{peso(total)}</span></div>
      {err && <div className="small" style={{ color: 'var(--over)' }}>{err}</div>}
      {open.map((o) => {
        const m = matchFor(o, data);
        return (
          <div key={o.id} className="row">
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.who} · {peso(o.amount)}</div>
              <div className="small muted">{m ? 'Came in ' + m.date.slice(5, 10) : o.for || 'IOU'}</div>
            </div>
            <button onClick={() => settle(o, m && m.row)} disabled={busy === o.id} className={'chip' + (m ? ' on' : '')} style={{ minHeight: 44, flexShrink: 0 }}>{busy === o.id ? 'Saving…' : m ? 'Match' : 'Paid back'}</button>
          </div>
        );
      })}
    </div>
  );
}
