import { NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase';
import { imageExtension, volunteerArchive, volunteerPhotoPath, type ExportVolunteer } from '@/lib/volunteer-export';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;
const privateHeaders = { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' };

export async function GET(req: Request) {
  if (!isAdminRequest(req))
    return NextResponse.json({error:'سجّل الدخول إلى لوحة الإدارة أولاً لتنزيل الملف.'},{status:401,headers:privateHeaders});
  const db=supabaseAdmin, base=process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!db || !base)
    return NextResponse.json({error:'إعدادات قاعدة البيانات غير مكتملة.'},{status:503,headers:privateHeaders});
  const rows: ExportVolunteer[]=[];
  const pageSize=500;
  for (let offset=0;;offset+=pageSize) {
    const {data,error}=await db.from('volunteers').select('id,full_name,avatar_url').order('id',{ascending:true}).range(offset,offset+pageSize-1);
    if(error || !data) return NextResponse.json({error:'تعذر تحميل قائمة المتطوعين.'},{status:502,headers:privateHeaders});
    rows.push(...data);
    if(data.length<pageSize) break;
  }
  rows.sort((a,b)=>a.full_name.localeCompare(b.full_name,'ar') || a.id.localeCompare(b.id));
  const stream=volunteerArchive(rows,async(url)=>{
    const path=volunteerPhotoPath(url,base);
    if(!path) return null;
    const {data,error}=await db.storage.from('volunteer-photos').download(path);
    if(error || !data || data.size===0 || data.size>20*1024*1024) return null;
    const bytes=new Uint8Array(await data.arrayBuffer());
    const extension=imageExtension(bytes);
    return extension ? {bytes,extension} : null;
  });
  return new Response(stream,{
    headers:{...privateHeaders,'Content-Type':'application/zip','Content-Disposition':'attachment; filename="sol-team-volunteers.zip"'}
  });
}
