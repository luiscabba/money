import { NextResponse } from 'next/server';
import { addDevice } from '../../../lib/store';
import { push } from '../../../lib/push';

export async function POST(req) {
  const { subscription, test } = await req.json();
  if (test) return NextResponse.json({ ok: true, sent: await push('Test from Moni', 'Push is working.', '/') });
  if (!subscription || !subscription.endpoint) return NextResponse.json({ error: 'no subscription' }, { status: 400 });
  await addDevice(subscription);
  return NextResponse.json({ ok: true });
}
