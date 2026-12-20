import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { isEntryRequest } from '@/lib/entry-auth';
import { validateEntry } from '@/lib/volunteer-entry';
import { revalidateVolunteer } from '@/lib/revalidate-volunteer';

export const dynamic = 'force-dynamic';

const noAuth = () => NextResponse.json({ error: 'انتهت الجلسة. أعد إدخال كلمة المرور.' }, { status: 401 });
const noDb = () => NextResponse.json({ error: 'إعدادات Supabase الخاصة بالخادم غير مكتملة (SUPABASE_SERVICE_ROLE_KEY).' }, { status: 503 });
const PHOTO_WARNING = 'الصورة غير منشورة في الموقع، لكن ملفها ما زال في التخزين العام. احذفه من Storage (volunteer-photos) إن سُحبت الموافقة.';

export async function GET(req: Request) {
  if (!isEntryRequest(req)) return noAuth();
  if (!supabaseAdmin) return noDb();
  const { data, error } = await supabaseAdmin.from('volunteers').select('*').order('position_rank', { ascending: true });
  if (error) return NextResponse.json({ error: 'تعذر تحميل القائمة.' }, { status: 500 });
  return NextResponse.json({ volunteers: data || [] }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: Request) {
  if (!isEntryRequest(req)) return noAuth();
  if (!supabaseAdmin) return noDb();
  const v = validateEntry(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error, field: v.field }, { status: 400 });
  const { error } = await supabaseAdmin.from('volunteers').insert(v.data); // insert only: never overwrites an existing member
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'معرّف الصفحة (slug) مستخدم لمتطوع آخر. غيّره ثم أعد المحاولة.', field: 'slug' }, { status: 409 });
    return NextResponse.json({ error: 'تعذر حفظ المتطوع.' }, { status: 500 });
  }
  revalidateVolunteer(String(v.data.slug));
  return NextResponse.json({ ok: true, slug: v.data.slug, consent_recorded_at: v.data.consent_recorded_at, warnings: !v.data.photo_public && v.data.avatar_url ? [PHOTO_WARNING] : [] });
}

export async function PUT(req: Request) {
  if (!isEntryRequest(req)) return noAuth();
  if (!supabaseAdmin) return noDb();
  const v = validateEntry(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error, field: v.field }, { status: 400 });
  const { slug, ...changes } = v.data; // slug is the key: never renamed (QR codes / links depend on it)
  // Only the columns the form owns are written, so social_links etc. are untouched.
  const { data, error } = await supabaseAdmin.from('volunteers').update({...changes, legacy_public: false}).eq('slug', slug as string).select('slug');
  if (error) {
    if (error.code === '23514') return NextResponse.json({ error: 'لا يمكن سحب توثيق الموافقة بينما بعض بيانات هذا المتطوع منشورة (مثل الروابط الاجتماعية). عدّلها من لوحة /admin أولاً.', field: 'consent_confirmed' }, { status: 409 });
    return NextResponse.json({ error: 'تعذر حفظ التعديلات.' }, { status: 500 });
  }
  if (!data || data.length === 0) return NextResponse.json({ error: 'المتطوع غير موجود.' }, { status: 404 });
  revalidateVolunteer(String(slug));
  return NextResponse.json({ ok: true, slug, consent_recorded_at: changes.consent_recorded_at, warnings: !changes.photo_public && changes.avatar_url ? [PHOTO_WARNING] : [] });
}
