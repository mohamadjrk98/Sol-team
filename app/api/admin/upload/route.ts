import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { isAdminRequest } from '@/lib/admin-auth';
import { MAX_VOLUNTEER_IMAGE_BYTES } from '@/lib/volunteer-image';
import { photoStoragePath, imageSignatureMatches, photoUploadFailure } from '@/lib/photo-storage';
const ALLOWED = ['image/jpeg','image/jpg','image/png','image/webp'];
const BUCKET = 'volunteer-photos';

export async function POST(req: Request) {
  if (!isAdminRequest(req)) return NextResponse.json({error:'انتهت جلسة الإدارة أو لا تملك صلاحية.'},{status:401});
  if (!supabaseAdmin) return NextResponse.json({error:'إعدادات Supabase الخاصة بالإدارة غير مكتملة.'},{status:503});
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return NextResponse.json({error:'لم يتم اختيار صورة.'},{status:400});
  if (!ALLOWED.includes(file.type)) return NextResponse.json({error:'نوع الصورة غير مدعوم. استخدم JPG أو PNG أو WEBP.'},{status:400});
  if (file.size > MAX_VOLUNTEER_IMAGE_BYTES) return NextResponse.json({error:'حجم الصورة الأصلية يجب ألا يتجاوز 5MB.'},{status:400});
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!imageSignatureMatches(file.type, buffer)) return NextResponse.json({error:'محتوى الملف لا يطابق صيغة الصورة.'},{status:400});
  const mime = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  const path = photoStoragePath(form?.get('slug'), mime);
  const bucket = supabaseAdmin.storage.from(BUCKET);
  try {
    const { error } = await bucket.upload(path, buffer, {contentType:mime, cacheControl:'31536000', upsert:false});
    if (error) {
      const failure = photoUploadFailure(error);
      console.warn('admin photo upload failed', { status: failure.status });
      return NextResponse.json({error:failure.error},{status:failure.status});
    }
  } catch (error) {
    const failure = photoUploadFailure(error);
    console.warn('admin photo upload failed', { status: failure.status });
    return NextResponse.json({error:failure.error},{status:failure.status});
  }
  return NextResponse.json({ok:true,url:bucket.getPublicUrl(path).data.publicUrl,path});
}
