import { NextResponse } from 'next/server';
import { applyOps, markUndone } from '../../../lib/ops';

// Undo only puts back cells the app captured before a change (or clears a nickname).
export async function POST(req) {
  const { ops } = await req.json();
  const clean = (Array.isArray(ops) ? ops : []).filter((o) => o && (o.op === 'restore' || o.op === 'rename' || o.op === 'goal_unmove' || o.op === 'add_rule' || o.op === 'forget_rule' || o.op === 'add_budget' || o.op === 'remove_budget' || o.op === 'holding_restore' || o.op === 'balance_drop')).slice(0, 40);
  if (!clean.length) return NextResponse.json({ error: 'nothing to undo' }, { status: 400 });
  const results = await applyOps(clean, 'undo');
  if (results.every((r) => r.ok)) await markUndone(clean).catch(() => null);
  return NextResponse.json({ results });
}
