import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { isEntryRequest } from '@/lib/entry-auth';
import { slugify } from '@/lib/volunteer-entry';

const MAX_SIZE = 2 * 1024 * 1024;
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const BUCKET = 'volunteer-photos';

export async function POST(req: Request) {
  if (!isEntryRequest(req)) return NextResponse.json({ error: 'انتهت الجلسة. أعد إدخال كلمة المرور.' }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: 'إعدادات Supabase الخاصة بالخادم غير مكتملة.' }, { status: 503 });
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'لم يتم اختيار صورة.' }, { status: 400 });
  const ext = EXT[file.type];
  if (!ext) return NextResponse.json({ error: 'نوع الصورة غير مدعوم. استخدم JPG أو PNG أو WEBP.' }, { status: 400 });
  if (file.size > MAX_SIZE) return NextResponse.json({ error: 'حجم الصورة يجب ألا يتجاوز 2MB.' }, { status: 400 });
  const folder = slugify(form?.get('slug')) || 'volunteer';
  const path = `${folder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`; // extension comes from the verified MIME type
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, cacheControl: '31536000' });
  if (error) return NextResponse.json({ error: 'تعذر رفع الصورة.' }, { status: 500 });
  return NextResponse.json({ ok: true, url: supabaseAdmin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl });
}
