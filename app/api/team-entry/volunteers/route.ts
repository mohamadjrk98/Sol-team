import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase';
import { isEntryRequest } from '@/lib/entry-auth';
import { validateEntry, slugify, newEntryPayload, editEntryPayload } from '@/lib/volunteer-entry';
import { volunteerEditIdentity } from '@/lib/volunteer-slug';
import { revalidateVolunteer } from '@/lib/revalidate-volunteer';

export const dynamic = 'force-dynamic';
const noAuth = () => NextResponse.json({ error: 'انتهت الجلسة. أعد إدخال كلمة المرور.' }, { status: 401 });
const noDb = () => NextResponse.json({ error: 'إعدادات قاعدة البيانات غير مكتملة.' }, { status: 503 });
const fields = 'id,slug,full_name,role,hierarchy_level,team_name,team_names,volunteer_status,position_rank,joined_date,joined_year,age,location,avatar_url,bio,motivation,skills,works,achievements,certificates,is_published,photo_public,show_location,card_enabled';

export async function GET(req: Request) {
  if (!isEntryRequest(req)) return noAuth();
  if (!supabaseAdmin) return noDb();
  const { data, error } = await supabaseAdmin.from('volunteers').select(fields).order('position_rank', { ascending: true });
  if (error) return NextResponse.json({ error: 'تعذر تحميل القائمة.' }, { status: 500 });
  return NextResponse.json({ volunteers: data || [] }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: Request) {
  if (!isEntryRequest(req)) return noAuth();
  if (!supabaseAdmin) return noDb();
  const body = await req.json().catch(() => ({}));
  if (body?.id) return NextResponse.json({ error: 'اختر بطاقة جديدة للإضافة.' }, { status: 400 });
  const v = validateEntry(body);
  if (!v.ok) return NextResponse.json({ error: v.error, field: v.field }, { status: 400 });

  // Generate a unique URL on the server, without overwriting members with the same name.
  const base = slugify(v.data.full_name) || 'volunteer';
  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = attempt === 0 && base !== 'volunteer' ? base : base.slice(0, 68) + '-' + randomUUID().slice(0, 8);
    const payload = newEntryPayload(v.data, slug, new Date().toISOString());
    const { data, error } = await supabaseAdmin.from('volunteers').insert(payload).select('id').single();
    if (!error && data?.id) {
      revalidateVolunteer(slug);
      return NextResponse.json({ ok: true, id: data.id, slug, published: true, photo_public: payload.photo_public });
    }
    if (error?.code !== '23505') return NextResponse.json({ error: 'تعذر حفظ المتطوع.' }, { status: 500 });
  }
  return NextResponse.json({ error: 'تعذر إنشاء رابط المتطوع. أعد المحاولة.' }, { status: 409 });
}

export async function PUT(req: Request) {
  if (!isEntryRequest(req)) return noAuth();
  if (!supabaseAdmin) return noDb();
  const body = await req.json().catch(() => ({}));
  const v = validateEntry(body);
  if (!v.ok) return NextResponse.json({ error: v.error, field: v.field }, { status: 400 });
  const identity = volunteerEditIdentity(body);
  if (!identity) return NextResponse.json({ error: 'حدّث الصفحة ثم اختر المتطوع المطلوب من القائمة. لم تتغير أي بيانات.' }, { status: 400 });
  const { id, slug } = identity;
  const { data: current, error: readError } = await supabaseAdmin.from('volunteers')
    .select('hierarchy_level,role,position_rank,volunteer_status,is_published,card_enabled,photo_public,show_location,avatar_url,location,legacy_public,links_public,consent_recorded_at')
    .eq('id', id).eq('slug', slug).maybeSingle();
  if (readError) return NextResponse.json({ error: 'تعذر تحميل بيانات المتطوع.' }, { status: 500 });
  if (!current) return NextResponse.json({ error: 'المتطوع غير موجود.' }, { status: 404 });

  const changes = editEntryPayload(v.data, current, new Date().toISOString());
  // The URL, status, age visibility, internal notes, social links, and existing
  // consent records are not writable by this form. Do not restore dismissed members.
  const { data, error } = await supabaseAdmin.from('volunteers').update({ ...changes, legacy_public: Boolean(current.legacy_public && current.links_public && !current.consent_recorded_at) }).eq('id', id).eq('slug', slug)
    .eq('volunteer_status', current.volunteer_status).select('slug');
  if (error) return NextResponse.json({ error: 'تعذر حفظ التعديلات.' }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: 'تغيّرت حالة المتطوع. حدّث القائمة وأعد المحاولة.' }, { status: 409 });
  revalidateVolunteer(slug);
  return NextResponse.json({ ok: true, id, slug, published: changes.is_published, photo_public: changes.photo_public });
}
