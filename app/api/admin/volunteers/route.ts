import { normalizeTeamNames, normalizeTeamName, normalizeTeamRole } from '@/lib/teams';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { isAdminRequest } from '@/lib/admin-auth';
import { revalidateVolunteer } from '@/lib/revalidate-volunteer';
import { volunteerEditIdentity } from '@/lib/volunteer-slug';
import { insertUniqueVolunteer } from '@/lib/volunteer-create';

export const dynamic = 'force-dynamic';

function deny(req: Request) { return !isAdminRequest(req) ? NextResponse.json({ error: 'انتهت جلسة الإدارة أو لا تملك صلاحية.' }, { status: 401 }) : null; }
function split(value: unknown) { return Array.isArray(value) ? value.map(String).map(x=>x.trim()).filter(Boolean) : String(value||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean); }
function numberOrNull(value: unknown) { const n=Number(value); return Number.isFinite(n)&&n>0?n:null; }
const flag=(v:unknown)=>v===true||v==='true';
function payloadFrom(body:any){
  const name=String(body.full_name||'').trim();
  const teamNames=normalizeTeamNames(split(body.team_names));
  return { full_name:name, role:normalizeTeamRole(String(body.role||'').trim())||'متطوع', hierarchy_level:body.hierarchy_level||'volunteer', department:String(body.department||'').trim()||null, team_name:teamNames[0]||normalizeTeamName(String(body.team_name||''))||null, team_names:teamNames, position_rank:numberOrNull(body.position_rank)??100, specialization:String(body.specialization||'').trim()||null, joined_year:numberOrNull(body.joined_year), joined_date:body.joined_date||null, location:String(body.location||'').trim()||null, age:numberOrNull(body.age), avatar_url:String(body.avatar_url||'').trim()||null, bio:String(body.bio||'').trim()||null, motivation:String(body.motivation||'').trim()||null, skills:split(body.skills), achievements:split(body.achievements), works:split(body.works), certificates:split(body.certificates), volunteer_status:body.volunteer_status||'active', exit_reason:String(body.exit_reason||'').trim()||null, is_featured:flag(body.is_featured),
    legacy_public:false, is_published:flag(body.is_published), photo_public:flag(body.photo_public), links_public:flag(body.links_public), show_age:flag(body.show_age), show_location:flag(body.show_location), card_enabled:flag(body.card_enabled),
    consent_recorded_at: flag(body.consent_confirmed) ? (String(body.consent_recorded_at||'').trim()||new Date().toISOString()) : null,
    consent_note:String(body.consent_note||'').trim()||null };
}
function consentError(p:any){
  const anyPublic=p.is_published||p.photo_public||p.links_public||p.card_enabled;
  return anyPublic&&!p.consent_recorded_at?'لا يمكن نشر الملف أو الصورة أو الروابط أو البطاقة دون تأكيد توثيق موافقة المتطوع.':null;
}
export async function GET(req:Request) {
  const d=deny(req); if(d)return d;
  if(!supabaseAdmin)return NextResponse.json({error:'إعدادات Supabase الخاصة بالإدارة غير مكتملة.'},{status:500});
  const {data,error}=await supabaseAdmin.from('volunteers').select('*').order('position_rank',{ascending:true});
  if(error)return NextResponse.json({error:error.message},{status:500});
  return NextResponse.json({volunteers:data||[]},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(req:Request) {
  const d=deny(req);if(d)return d;
  const body=await req.json().catch(()=>null);
  const db=supabaseAdmin;
  if(!db)return NextResponse.json({error:'إعدادات Supabase الخاصة بالإدارة غير مكتملة.'},{status:500});
  if(!body || typeof body!=='object' || body.id)return NextResponse.json({error:'اختر بطاقة جديدة للإضافة.'},{status:400});
  const p=payloadFrom(body);
  if(p.full_name.length<2 || p.full_name.length>100)return NextResponse.json({error:'يرجى إدخال الاسم الكامل (حرفان على الأقل).'}, {status:400});
  const ce=consentError(p);if(ce)return NextResponse.json({error:ce},{status:400});
  const result=await insertUniqueVolunteer(p.full_name,slug=>db.from('volunteers').insert({...p,slug}));
  if(result.error)return NextResponse.json({error:result.conflict?'تعذر إنشاء رابط فريد، حاول مجدداً.':result.error.message},{status:result.conflict?409:500});
  revalidateVolunteer(result.slug);
  return NextResponse.json({ok:true,slug:result.slug});
}
export async function PUT(req:Request) {
  const d=deny(req);if(d)return d;
  const body=await req.json().catch(()=>null);
  if(!supabaseAdmin)return NextResponse.json({error:'إعدادات Supabase الخاصة بالإدارة غير مكتملة.'},{status:500});
  const identity=volunteerEditIdentity(body);
  // Reject old cached forms and accidental slug collisions; only modify a selected row.
  if(!identity)return NextResponse.json({error:'حدّث صفحة الإدارة واختر المتطوع المطلوب تعديله من القائمة. لم تتغير أي بيانات.'},{status:400});
  const p=payloadFrom(body);
  if(p.full_name.length<2 || p.full_name.length>100)return NextResponse.json({error:'يرجى إدخال الاسم الكامل (حرفان على الأقل).'}, {status:400});
  const ce=consentError(p);if(ce)return NextResponse.json({error:ce},{status:400});
  const {data,error}=await supabaseAdmin.from('volunteers').update(p).eq('id',identity.id).eq('slug',identity.slug).select('slug');
  if(error)return NextResponse.json({error:error.message},{status:500});
  if(data?.length!==1)return NextResponse.json({error:'البطاقة المحددة لم تعد موجودة أو تغيّرت. حدّث القائمة. لم تتغير أي بيانات.'},{status:409});
  revalidateVolunteer(identity.slug);
  const warnings=(!p.photo_public&&p.avatar_url)?['الصورة غير منشورة في الموقع، لكن ملف الصورة ما زال في التخزين العام. احذفه من Storage (volunteer-photos) إذا سُحبت الموافقة.']:[];
  return NextResponse.json({ok:true,slug:identity.slug,warnings});
}
export async function DELETE(req:Request) {
  const d=deny(req);if(d)return d;
  if(!supabaseAdmin)return NextResponse.json({error:'إعدادات Supabase الخاصة بالإدارة غير مكتملة.'},{status:500});
  const params=new URL(req.url).searchParams;
  const identity=volunteerEditIdentity({id:params.get('id'),slug:params.get('slug')});
  if(!identity)return NextResponse.json({error:'حدّث صفحة الإدارة واختر البطاقة المطلوبة.'},{status:400});
  const {data,error}=await supabaseAdmin.from('volunteers').delete().eq('id',identity.id).eq('slug',identity.slug).select('slug');
  if(error)return NextResponse.json({error:error.message},{status:500});
  if(data?.length!==1)return NextResponse.json({error:'البطاقة غير موجودة أو تغيّرت. حدّث القائمة.'},{status:409});
  revalidateVolunteer(identity.slug);
  return NextResponse.json({ok:true});
}
