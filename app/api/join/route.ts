import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { validateJoin } from '@/lib/validation';
import { JOIN_GENERIC_OK, saveApplication } from '@/lib/join';
import { clientIp, rateLimit } from '@/lib/rate-limit';

const MAX_BODY_BYTES = 20_000;

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!rateLimit(`join:ip:${ip}`, 5, 10 * 60_000))
    return NextResponse.json({ error: 'محاولات كثيرة. حاول مرة أخرى بعد قليل.' }, { status: 429 });

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return NextResponse.json({ error: 'حجم الطلب كبير جداً.' }, { status: 413 });
  let body: unknown = {};
  try { body = JSON.parse(raw); } catch { /* validateJoin rejects the empty object */ }

  const v = validateJoin(body);
  if (!v.ok) return NextResponse.json({ error: v.error, field: v.field }, { status: 400 });

  if (!rateLimit(`join:email:${v.data.email}`, 3, 60 * 60_000))
    return NextResponse.json({ error: 'محاولات كثيرة. حاول مرة أخرى بعد قليل.' }, { status: 429 });

  if (!supabaseAdmin)
    return NextResponse.json({ error: 'نظام استقبال الطلبات غير متصل بقاعدة البيانات حالياً. تواصل مع الإدارة.' }, { status: 503 });

  const outcome = await saveApplication((row) => supabaseAdmin!.from('join_applications').insert(row), v.data);
  if (outcome.kind === 'failed')
    return NextResponse.json({ error: 'تعذر حفظ الطلب حالياً. حاول مرة أخرى لاحقاً.' }, { status: 500 });

  // 'saved' and 'duplicate' deliberately return the identical response.
  return NextResponse.json({ ok: true, message: JOIN_GENERIC_OK });
}
