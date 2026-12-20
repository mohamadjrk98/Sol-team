import { normalizeTeamNames, normalizeTeamName, normalizeTeamRole } from '@/lib/teams';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { isAdminRequest } from '@/lib/admin-auth';
import { revalidatePath } from 'next/cache';

function deny(req: Request) { return !isAdminRequest(req) ? NextResponse.json({ error: 'انتهت جلسة الإدارة أو لا تملك صلاحية.' }, { status: 401 }) : null; }
function split(value: unknown) { return Array.isArray(value) ? value.map(String).map(x=>x.trim()).filter(Boolean) : String(value||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean); }
function numberOrNull(value: unknown) { const n=Number(value); return Number.isFinite(n)&&n>0?n:null; }
const flag=(v:unknown)=>v===true||v==='true';
function revalidatePublic(slug:string){for(const p of ['/','/volunteers',`/volunteers/${slug}`,`/volunteers/${slug}/card`,'/star-vote','/transparency'])revalidatePath(p)}
function payloadFrom(body:any){
  const name=String(body.full_name||'').trim();
  const slug=String(body.slug||'').trim().toLowerCase().replace(/[\u064B-\u0652]/g,'').replace(/[^a-z0-9\u0600-\u06FF]+/g,'-').replace(/^-+|-+$/g,'');
  const teamNames=normalizeTeamNames(split(body.team_names));
  return { slug, full_name:name, role:normalizeTeamRole(String(body.role||'').trim())||'متطوع', hierarchy_level:body.hierarchy_level||'volunteer', department:String(body.department||'').trim()||null, team_name:teamNames[0]||normalizeTeamName(String(body.team_name||''))||null, team_names:teamNames, position_rank:numberOrNull(body.position_rank)??100, specialization:String(body.specialization||'').trim()||null, joined_year:numberOrNull(body.joined_year), joined_date:body.joined_date||null, location:String(body.location||'').trim()||null, age:numberOrNull(body.age), avatar_url:String(body.avatar_url||'').trim()||null, bio:String(body.bio||'').trim()||null, motivation:String(body.motivation||'').trim()||null, skills:split(body.skills), achievements:split(body.achievements), works:split(body.works), certificates:split(body.certificates), social_links:body.social_links||{}, volunteer_status:body.volunteer_status||'active', exit_reason:String(body.exit_reason||'').trim()||null, is_featured:flag(body.is_featured),
    legacy_public:false, is_published:flag(body.is_published), photo_public:flag(body.photo_public), links_public:flag(body.links_public), show_age:flag(body.show_age), show_location:flag(body.show_location), card_enabled:flag(body.card_enabled),
    consent_recorded_at: flag(body.consent_confirmed) ? (String(body.consent_recorded_at||'').trim()||new Date().toISOString()) : null,
    consent_note:String(body.consent_note||'').trim()||null };
}
function consentError(p:any){
  const anyPublic=p.is_published||p.photo_public||p.links_public||p.card_enabled;
  return anyPublic&&!p.consent_recorded_at?'لا يمكن نشر الملف أو الصورة أو الروابط أو البطاقة دون تأكيد توثيق موافقة المتطوع.':null;
}
export async function GET(req:Request){ const d=deny(req);if(d)return d;if(!supabaseAdmin)return NextResponse.json({error:'إعدادات Supabase الخاصة بالإدارة غير مكتملة.'},{status:500});const{data,error}=await supabaseAdmin.from('volunteers').select('*').order('position_rank',{ascending:true});if(error)return NextResponse.json({error:error.message},{status:500});return NextResponse.json({volunteers:data||[]}); }
export async function POST(req:Request){ const d=deny(req);if(d)return d;const body=await req.json();if(!supabaseAdmin)return NextResponse.json({error:'إعدادات Supabase الخاصة بالإدارة غير مكتملة.'},{status:500});const p=payloadFrom(body);if(!p.full_name||!p.slug)return NextResponse.json({error:'الاسم الكامل ومعرّف الصفحة مطلوبان.'},{status:400});const ce=consentError(p);if(ce)return NextResponse.json({error:ce},{status:400});const{error}=await supabaseAdmin.from('volunteers').insert(p);if(error)return NextResponse.json({error:error.message},{status:500});revalidatePublic(p.slug);return NextResponse.json({ok:true,slug:p.slug}); }
export async function PUT(req:Request){ const d=deny(req);if(d)return d;const body=await req.json();if(!supabaseAdmin)return NextResponse.json({error:'إعدادات Supabase الخاصة بالإدارة غير مكتملة.'},{status:500});const p=payloadFrom(body);if(!p.full_name||!p.slug)return NextResponse.json({error:'الاسم الكامل ومعرّف الصفحة مطلوبان.'},{status:400});const ce=consentError(p);if(ce)return NextResponse.json({error:ce},{status:400});const{error}=await supabaseAdmin.from('volunteers').upsert(p,{onConflict:'slug'});if(error)return NextResponse.json({error:error.message},{status:500});revalidatePublic(p.slug);const warnings=(!p.photo_public&&p.avatar_url)?['الصورة غير منشورة في الموقع، لكن ملف الصورة ما زال في التخزين العام. احذفه من Storage (volunteer-photos) إذا سُحبت الموافقة.']:[];return NextResponse.json({ok:true,slug:p.slug,warnings}); }
export async function DELETE(req:Request){ const d=deny(req);if(d)return d;if(!supabaseAdmin)return NextResponse.json({error:'إعدادات Supabase الخاصة بالإدارة غير مكتملة.'},{status:500});const slug=new URL(req.url).searchParams.get('slug');if(!slug)return NextResponse.json({error:'معرّف المتطوع مطلوب.'},{status:400});const{error}=await supabaseAdmin.from('volunteers').delete().eq('slug',slug);if(error)return NextResponse.json({error:error.message},{status:500});revalidatePublic(slug);return NextResponse.json({ok:true}); }
