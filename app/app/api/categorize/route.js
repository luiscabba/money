import { NextResponse } from 'next/server';
import { categorize } from '../../../lib/ops';

export async function POST(req) {
  const { row, category, remember } = await req.json();
  try {
    return NextResponse.json({ ok: true, undo: await categorize(row, category, !!remember) });
  } catch (e) {
    return NextResponse.json({ error: String(e && e.message ? e.message : e) }, { status: 400 });
  }
}
