import { NextResponse } from 'next/server';
import { isAdminRequest } from '@/lib/admin-auth';
import { createClient } from '@supabase/supabase-js';
import { unstable_noStore as noStore } from 'next/cache';
import { imageExtension, volunteerArchive, volunteerPhotoPath, type ExportVolunteer } from '@/lib/volunteer-export';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';
export const runtime = 'nodejs';
export const maxDuration = 60;
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  'CDN-Cache-Control': 'no-store',
  'Vercel-CDN-Cache-Control': 'no-store',
  'Pragma': 'no-cache',
  'Expires': '0',
  Vary: 'Cookie',
  'X-Content-Type-Options': 'nosniff'
};

export async function GET(req: Request) {
  if (!isAdminRequest(req))
    return NextResponse.json({error:'سجّل الدخول إلى لوحة الإدارة أولاً لتنزيل الملف.'},{status:401,headers:privateHeaders});
  noStore();
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !base)
    return NextResponse.json({error:'إعدادات قاعدة البيانات غير مكتملة.'},{status:503,headers:privateHeaders});
  // Use a fresh server-only client and explicitly disable caching on every
  // PostgREST and Storage read, not just on the outer ZIP response.
  const db=createClient(base,key,{
    auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:(input,init)=>{
      const headers=new Headers(init?.headers);
      headers.set('Cache-Control','no-cache, no-store');
      headers.set('Pragma','no-cache');
      return fetch(input,{...init,headers,cache:'no-store',next:{revalidate:0}});
    }}
  });
  const generatedAt=new Date().toISOString();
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
  },generatedAt);
  const stamp=generatedAt.replace(/[:.]/g,'-');
  return new Response(stream,{
    headers:{...privateHeaders,'Content-Type':'application/zip','Content-Disposition':`attachment; filename="sol-team-volunteers-${stamp}.zip"`}
  });
}
