import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { isEntryRequest } from '@/lib/entry-auth';
import { photoStoragePath, imageSignatureMatches, photoUploadFailure } from '@/lib/photo-storage';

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
  if (!imageSignatureMatches(file.type, bytes)) return NextResponse.json({ error: 'محتوى الملف لا يطابق صيغة الصورة.' }, { status: 400 });
  const path = photoStoragePath(form?.get('slug'), file.type);
  const bucket = supabaseAdmin.storage.from(BUCKET);
  try {
    const { error } = await bucket.upload(path, bytes, { contentType: file.type, cacheControl: '31536000', upsert: false });
    if (error) {
      const failure = photoUploadFailure(error);
      console.warn('team-entry photo upload failed', { status: failure.status });
      return NextResponse.json({ error: failure.error }, { status: failure.status });
    }
  } catch (error) {
    const failure = photoUploadFailure(error);
    console.warn('team-entry photo upload failed', { status: failure.status });
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  return NextResponse.json({ ok: true, url: bucket.getPublicUrl(path).data.publicUrl });
}
