import { NextResponse } from 'next/server';
import { authorizedApp } from '../../../lib/core';
import { exportTabs } from '../../../lib/sheetio';
import { saveWidgetSnapshot } from '../../../lib/widgetSnapshot';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// The sheet mirror. ?since=<ISO> returns only transactions changed since then; without it, every tab.
export async function GET(req) {
  if (!authorizedApp(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const since = new URL(req.url).searchParams.get('since');
  const out = await exportTabs(since && !isNaN(new Date(since)) ? new Date(since).toISOString() : null);
  // The sheet sync runs every 10 minutes, so it also refreshes the widgets' snapshot. A failure there never stops the mirror.
  try { await saveWidgetSnapshot(); } catch (e) { console.error('widget snapshot', e); }
  return NextResponse.json(out);
}
