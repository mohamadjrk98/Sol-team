import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { isEntryRequest } from '@/lib/entry-auth';
import { slugify } from '@/lib/volunteer-entry';

import { MAX_VOLUNTEER_IMAGE_BYTES, volunteerImageError } from '@/lib/volunteer-image';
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
  const issue = volunteerImageError(file);
  if (issue || file.size > MAX_VOLUNTEER_IMAGE_BYTES) return NextResponse.json({ error: issue || 'حجم الصورة يجب ألا يتجاوز 5MB.' }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const valid = file.type === 'image/jpeg' && bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    || file.type === 'image/png' && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    || file.type === 'image/webp' && bytes.length >= 12 && bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP';
  if (!valid) return NextResponse.json({ error: 'محتوى الملف لا يطابق صيغة الصورة.' }, { status: 400 });
  const folder = slugify(form?.get('slug')) || 'volunteer';
  const path = `${folder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`; // extension comes from the verified MIME type
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, { contentType: file.type, cacheControl: '31536000' });
  if (error) return NextResponse.json({ error: 'تعذر رفع الصورة.' }, { status: 500 });
  return NextResponse.json({ ok: true, url: supabaseAdmin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl });
}
