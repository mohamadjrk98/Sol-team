import { NextResponse } from 'next/server';
import { ENTRY_COOKIE, ENTRY_SESSION_MAX_AGE, createEntryToken, entryConfigured, isEntryRequest, verifyEntryPassword } from '@/lib/entry-auth';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return NextResponse.json({ configured: entryConfigured(), authenticated: isEntryRequest(req) }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: Request) {
  if (!entryConfigured())
    return NextResponse.json({ error: 'لم يُضبط الدخول بعد: عيّن ENTRY_PASSWORD (8 أحرف فأكثر) وENTRY_SESSION_SECRET (16 فأكثر) في متغيرات البيئة.' }, { status: 503 });
  if (!rateLimit(`entry-login:${clientIp(req)}`, 7, 10 * 60_000))
    return NextResponse.json({ error: 'محاولات كثيرة. حاول لاحقاً.' }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  if (!verifyEntryPassword(String(body?.password || '')))
    return NextResponse.json({ error: 'كلمة المرور غير صحيحة.' }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ENTRY_COOKIE, createEntryToken(), {
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: ENTRY_SESSION_MAX_AGE
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ENTRY_COOKIE, '', { httpOnly: true, sameSite: 'strict', path: '/', maxAge: 0 });
  return res;
}
