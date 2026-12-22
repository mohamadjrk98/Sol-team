import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { normalizeVolunteerSlug } from '../lib/volunteer-slug.ts';
import { MAX_VOLUNTEER_IMAGE_BYTES, SAFE_IMAGE_UPLOAD_BYTES, volunteerImageError } from '../lib/volunteer-image.ts';
import * as auth from '../lib/admin-auth.ts';
import { photoStorageFolder, photoStoragePath, imageSignatureMatches, photoUploadFailure } from '../lib/photo-storage.ts';

process.env.ADMIN_PASSWORD = 'a-strong-test-password';
process.env.ADMIN_SESSION_SECRET = 's'.repeat(32);

test('volunteer slugs normalize Arabic routes and preserve English and malformed inputs', () => {
  const slug = 'مايا-غيث-اسماعيل';
  assert.equal(normalizeVolunteerSlug(encodeURIComponent(slug)), slug);
  assert.equal(normalizeVolunteerSlug(slug), slug);
  assert.equal(normalizeVolunteerSlug('mohamad-aljrk'), 'mohamad-aljrk');
  assert.equal(normalizeVolunteerSlug('%E0%'), '%E0%');
  const db = readFileSync('lib/supabase.ts', 'utf8');
  assert.equal((db.match(/slug = normalizeVolunteerSlug\(slug\)/g) || []).length, 2);
  assert.match(readFileSync('app/volunteers/[slug]/card/page.tsx','utf8'), /force-dynamic/);
});
test('quick PIN is only valid with a separate signed trusted-device token', () => {
  const device = auth.createAdminDeviceToken();
  const session = auth.createAdminSessionToken();
  assert.equal(auth.verifyAdminPassword('0'), false);
  assert.equal(auth.verifyAdminQuickPin('0', null), false);
  assert.equal(auth.verifyAdminQuickPin('0', session), false);
  assert.equal(auth.verifyAdminQuickPin('0', device), true);
  assert.equal(auth.verifyAdminQuickPin('1', device), false);
  assert.equal(auth.verifyAdminSessionToken(device), false);
  assert.equal(auth.verifyAdminSessionToken(session + '.junk'), false);
  assert.equal(auth.verifyAdminDeviceToken(device + '.junk'), false);
  assert.equal(auth.verifyAdminDeviceToken(device.slice(0,-1)), false);
  assert.equal(auth.verifyAdminDeviceToken(device, Date.now() + 8 * 86400000), false);
  const old = process.env.ADMIN_PASSWORD;
  process.env.ADMIN_PASSWORD = 'a-different-password';
  assert.equal(auth.verifyAdminQuickPin('0', device), false);
  assert.equal(auth.verifyAdminSessionToken(session), false);
  process.env.ADMIN_PASSWORD = old;
});
test('logo gate is three taps and daily puzzle is removed while daily question stays', () => {
  assert.match(readFileSync('components/Header.tsx','utf8'), /taps.current.length >= 3/);
  assert.equal(existsSync('app/daily-puzzle/page.tsx'), false);
  assert.equal(existsSync('components/DailyPuzzle.tsx'), false);
  for (const path of ['app/page.tsx','app/globals.css','components/Footer.tsx','components/Header.tsx'])
    assert.doesNotMatch(readFileSync(path,'utf8'), /daily-puzzle|DailyPuzzle|sol-puzzle|لغز الذكاء/);
  assert.match(readFileSync('app/page.tsx','utf8'), /DailyQuestion/);
});
test('volunteer source images accept 5 MiB and reject larger or invalid files', () => {
  assert.equal(MAX_VOLUNTEER_IMAGE_BYTES, 5242880);
  assert.equal(volunteerImageError({size:MAX_VOLUNTEER_IMAGE_BYTES, type:'image/png'}), null);
  assert.notEqual(volunteerImageError({size:MAX_VOLUNTEER_IMAGE_BYTES+1, type:'image/png'}), null);
  assert.notEqual(volunteerImageError({size:1000, type:'image/svg+xml'}), null);
  assert.notEqual(volunteerImageError({size:0, type:'image/jpeg'}), null);
  assert.ok(SAFE_IMAGE_UPLOAD_BYTES < 4500000);
});


test('photo storage keys are valid ASCII even when the volunteer slug is Arabic', () => {
  assert.equal(photoStorageFolder('latin-volunteer'), 'latin-volunteer');
  assert.equal(photoStorageFolder(''), 'volunteer');
  const name = 'متطوع-تجريبي';
  const key = photoStorageFolder(name);
  assert.match(key, /^volunteer-[a-f0-9]{24}$/);
  assert.equal(photoStorageFolder(name), key);
  assert.notEqual(photoStorageFolder('متطوعة-تجريبية'), key);
  for (const slug of [name, 'arabic-عربي', '../escape', 'éé', 'a/b', '%2e%2e', 'a'.repeat(90), null]) {
    const path = photoStoragePath(slug, 'image/png');
    assert.match(path, /^[a-z0-9-]+\/[0-9]+-[a-f0-9-]+\.png$/);
    assert.doesNotMatch(path, /\.\./);
  }
  assert.notEqual(photoStoragePath(name, 'image/png'), photoStoragePath(name, 'image/png'));
  assert.throws(() => photoStoragePath(name, 'image/svg+xml'));
  assert.throws(() => photoStoragePath(name, '__proto__'));
  assert.match(photoStoragePath(name, 'image/jpeg'), /\.jpg$/);
  for (const source of ['app/api/admin/upload/route.ts','app/api/team-entry/upload/route.ts'])
    assert.match(readFileSync(source, 'utf8'), /photoStoragePath\(form\?\.get\('slug'\)/);
});
test('photo signature checks and storage errors do not expose private object paths', () => {
  assert.ok(imageSignatureMatches('image/png', Buffer.from([137,80,78,71,13,10,26,10])));
  assert.ok(imageSignatureMatches('image/jpeg', Buffer.from([255,216,255,0])));
  assert.ok(imageSignatureMatches('image/webp', Buffer.from('RIFF0000WEBP')));
  assert.equal(imageSignatureMatches('image/jpeg', Buffer.from('not a photo')), false);
  const result = photoUploadFailure({ statusCode: '400', message: 'Invalid key: secret-name/123.jpg' });
  assert.equal(result.status, 502);
  assert.ok(!result.error.includes('secret-name'));
  assert.equal(photoUploadFailure({statusCode:'413'}).status, 413);
  assert.equal(photoUploadFailure({statusCode:'403'}).status, 503);
});

test('the six current teams are available in all entry surfaces and legacy office maps only to media', async () => {
  const { TEAMS, normalizeTeamNames, LEGACY_MEDIA_TEAM } = await import('../lib/teams.ts');
  const { validateEntry } = await import('../lib/volunteer-entry.ts');
  assert.equal(TEAMS.length, 6);
  assert.ok(TEAMS.includes('الفريق الإعلامي'));
  assert.ok(TEAMS.includes('فريق التوعية'));
  assert.ok(TEAMS.includes('فريق الأرشيف الإلكتروني'));
  assert.ok(!TEAMS.includes(LEGACY_MEDIA_TEAM));
  assert.deepEqual(normalizeTeamNames([LEGACY_MEDIA_TEAM, 'فريق التبرعات', 'الفريق الإعلامي']), ['الفريق الإعلامي','فريق التبرعات']);
  const result = validateEntry({full_name:'عضو تجريبي', team_names:[LEGACY_MEDIA_TEAM,'فريق التبرعات']});
  assert.ok(result.ok);
  assert.deepEqual(result.data.team_names,['الفريق الإعلامي','فريق التبرعات']);
  for (const team of TEAMS) assert.ok(validateEntry({full_name:'عضو تجريبي',team_names:[team]}).ok,team);
  for (const file of ['components/TeamEntry.tsx','app/admin/page.tsx','app/join/page.tsx','app/volunteer-registration/page.tsx','app/api/volunteer-registration/route.ts','components/OrganizationChart.tsx','components/VolunteerSearch.tsx'])
    assert.match(readFileSync(file,'utf8'), /\bTEAMS\b/,file);
  assert.doesNotMatch(readFileSync('components/TeamEntry.tsx','utf8'), /TEAMS\.filter/);
});
test('membership ID uses the full slug, and the upper join button alone is removed', async () => {
  const { memberId } = await import('../lib/member-id.ts');
  assert.equal(memberId(1,'ميسان-سامر-الجدي'),'SOL-001-ميسان-سامر-الجدي');
  assert.equal(memberId(30,'example-user'),'SOL-030-EXAMPLE-USER');
  assert.equal(memberId(10,'a'.repeat(80)),'SOL-010-'+'A'.repeat(80));
  assert.doesNotMatch(readFileSync('components/MembershipCard.tsx','utf8'),/slug\.slice/);
  assert.doesNotMatch(readFileSync('components/Header.tsx','utf8'), /href="\/join"/);
  assert.ok(existsSync('app/join/page.tsx'));
});

test('new volunteer names produce complete, unambiguous slugs and punctuation is ignored', async () => {
  const { volunteerNameSlug, volunteerEditIdentity } = await import('../lib/volunteer-slug.ts');
  assert.equal(volunteerNameSlug('Ali Example'), 'ali-example');
  assert.equal(volunteerNameSlug('Amani Example'), 'amani-example');
  assert.equal(volunteerNameSlug('ميسان سامر الجدي'), 'ميسان-سامر-الجدي');
  assert.equal(volunteerNameSlug('،،،'), '');
  assert.equal(volunteerEditIdentity({slug:'a'}), null);
  const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  assert.deepEqual(volunteerEditIdentity({id,slug:'a'}),{id,slug:'a'});
  assert.deepEqual(volunteerEditIdentity({id,slug:'،'}),{id,slug:'،'});
});
test('creating duplicate names inserts a second row, without touching the first', async () => {
  const { insertUniqueVolunteer } = await import('../lib/volunteer-create.ts');
  const rows = new Map([['a','Legacy record'],['ali-example','Existing Ali']]);
  const result = await insertUniqueVolunteer('Ali Example', async slug => {
    if(rows.has(slug)) return {error:{code:'23505'}};
    rows.set(slug,'New Ali'); return {error:null};
  },()=> '1234abcd');
  assert.equal(result.slug,'ali-example-1234abcd');
  assert.equal(rows.get('a'),'Legacy record');
  assert.equal(rows.get('ali-example'),'Existing Ali');
  assert.equal(rows.get(result.slug),'New Ali');
  assert.equal(rows.size,3);
  const fail = await insertUniqueVolunteer('Amani Example', async()=>({error:{code:'23505'}}),()=> '1234abcd');
  assert.equal(fail.conflict,true);
  assert.equal(fail.slug,null);
  let attempts=0;
  const other = await insertUniqueVolunteer('Amani Example', async()=>{attempts++;return{error:{code:'42501'}}});
  assert.equal(attempts,1);assert.equal(other.conflict,false);
});
test('both admin surfaces edit a selected immutable ID and never infer an edit from a typed slug', async () => {
  const ui=readFileSync('app/admin/page.tsx','utf8');
  const teamUi=readFileSync('components/TeamEntry.tsx','utf8');
  const admin=readFileSync('app/api/admin/volunteers/route.ts','utf8');
  const entry=readFileSync('app/api/team-entry/volunteers/route.ts','utf8');
  assert.match(ui,/const method = selected.id \? 'PUT' : 'POST'/);
  assert.doesNotMatch(ui,/volunteers\.some\(v => v\.slug|!selected\.slug\) setSelected|name="slug"/);
  assert.match(teamUi,/id: mode === 'edit' \? f.id : undefined/);
  for(const route of [admin,entry]){
    assert.doesNotMatch(route,/\.upsert\(/);
    assert.match(route,/volunteerEditIdentity\(body\)/);
    assert.match(route,/\.update\([^\n]+\.eq\('id',/);
  }
  assert.match(admin,/insertUniqueVolunteer\(p.full_name/);
  assert.match(entry,/\.insert\(payload\).select\('id'\).single\(\)/);
});

test('volunteer ZIP includes all names, preserves Arabic and English filenames, avoids collisions and reports missing files', async () => {
  const { volunteerArchive, exportFilename, imageExtension } = await import('../lib/volunteer-export.ts');
  const { unzipSync, strFromU8 } = await import('fflate');
  const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,1]);
  const jpeg=new Uint8Array(2000000); jpeg.set([255,216,255]);
  const rows=[
    {id:'1',full_name:'ميسان سامر الجدي',avatar_url:'png'},
    {id:'2',full_name:'Ali Example',avatar_url:'jpg'},
    {id:'3',full_name:'Ali Example',avatar_url:'jpg'},
    {id:'4',full_name:'=Untrusted',avatar_url:null},
    {id:'5',full_name:'../Other',avatar_url:'jpg'},
    {id:'6',full_name:'Missing',avatar_url:'missing'}
  ];
  const archive=volunteerArchive(rows,async url => url==='missing' ? null : url==='png' ? {bytes:png,extension:'png'} : {bytes:jpeg,extension:'jpg'});
  const data=new Uint8Array(await new Response(archive).arrayBuffer());
  assert.ok(data.length>4500000,'test archive exceeds a normal Vercel response');
  const files=unzipSync(data);
  assert.deepEqual(files['photos/ميسان سامر الجدي.png'],png);
  assert.deepEqual(files['photos/Ali Example.jpg'],jpeg);
  assert.deepEqual(files['photos/Ali Example (2).jpg'],jpeg);
  assert.deepEqual(files['photos/Other.jpg'],jpeg);
  assert.ok(Object.keys(files).every(k=>!k.includes('../')));
  const csv=strFromU8(files['volunteers.csv']);
  assert.ok(csv.includes('ميسان سامر الجدي') && csv.includes("'=Untrusted") && csv.includes('لا توجد صورة') && csv.includes('تعذر تنزيل الصورة'));
  assert.ok(strFromU8(files['README.txt']).includes('عدد الأسماء: 6'));
  assert.equal(exportFilename('NUL'),'_NUL');
  assert.equal(imageExtension(png),'png');
  assert.equal(imageExtension(jpeg),'jpg');
  assert.equal(imageExtension(Uint8Array.from([1,2,3])),null);
});

test('volunteer export only accepts our own photo bucket and requires an admin session', async () => {
  const { volunteerPhotoPath } = await import('../lib/volunteer-export.ts');
  const base='https://example.supabase.co';
  const prefix=base+'/storage/v1/object/public/volunteer-photos/';
  assert.equal(volunteerPhotoPath(prefix+'alice/a.jpg',base),'alice/a.jpg');
  assert.equal(volunteerPhotoPath(prefix+'%D8%A7.jpg',base),'ا.jpg');
  for(const url of ['https://evil.example/storage/v1/object/public/volunteer-photos/a.jpg',prefix+'%2e%2e/secret.jpg',prefix+'a%2f..%2fb',base+'/storage/v1/object/public/private/example.jpg'])
    assert.equal(volunteerPhotoPath(url,base),null,url);
  const route=readFileSync('app/api/admin/export-volunteers/route.ts','utf8');
  assert.ok(route.indexOf('if (!isAdminRequest(req))')<route.indexOf("db.from('volunteers')"));
  assert.match(route,/select\('id,full_name,avatar_url'\)/);
  assert.match(route,/private, no-store/);
  assert.match(route,/export const fetchCache = 'force-no-store'/);
  assert.match(route,/cache:'no-store'/);
  assert.match(route,/'Vercel-CDN-Cache-Control': 'no-store'/);
  assert.match(route,/generatedAt/);
  assert.doesNotMatch(readFileSync('app/admin/page.tsx','utf8'),/export-volunteers/);
  assert.match(route,/new Response\(stream/);
  assert.doesNotMatch(readFileSync('app/admin/page.tsx','utf8'),/تنزيل أسماء وصور المتطوعين/);
});

test('subsequent archive generation includes a newly added profile image and a fresh generation time', async () => {
  const { volunteerArchive } = await import('../lib/volunteer-export.ts');
  const { unzipSync, strFromU8 } = await import('fflate');
  const row={id:'one',full_name:'Test Member',avatar_url:null};
  const bytes=Uint8Array.from([255,216,255,1]);
  const getPhoto=async()=>({bytes,extension:'jpg'});
  async function exportAt(time) {
    return unzipSync(new Uint8Array(await new Response(volunteerArchive([row],getPhoto,time)).arrayBuffer()));
  }
  const first=await exportAt('2026-12-21T20:00:00Z');
  assert.equal(first['photos/Test Member.jpg'],undefined);
  row.avatar_url='image';
  const second=await exportAt('2026-12-21T20:01:00Z');
  assert.deepEqual(second['photos/Test Member.jpg'],bytes);
  assert.match(strFromU8(second['README.txt']),/2026-12-21T20:01:00Z/);
});

test('compact header preserves three-tap entry, hides two links only from navigation, and supports compact laptop menu', () => {
  const header=readFileSync('components/Header.tsx','utf8');
  const css=readFileSync('app/review-refinements.css','utf8');
  const original=readFileSync('app/globals.css','utf8');
  assert.doesNotMatch(header,/\['\/(?:projects|transparency)'/);
  assert.ok(existsSync('app/projects/page.tsx') && existsSync('app/transparency/page.tsx'));
  assert.match(header,/aria-controls="sol-main-navigation"/);
  assert.match(header,/aria-expanded=\{menuOpen\}/);
  assert.match(css,/@media \(max-width: 1279px\)/);
  assert.match(css,/100dvh - var\(--sol-site-header-height\)/);
  assert.doesNotMatch(original,/translateY\(-4px\);\s*\}\s*\}\s*\/\* \.sol-v4-journey/);
  assert.match(css,/object-position: center; margin: 0; padding: 0; transform: none !important/);
});
test('quote has an accessible compact touch target and the card headers are not affected by page printing', () => {
  const quote=readFileSync('components/SolQuoteGift.tsx','utf8');
  const card=readFileSync('components/MembershipCard.tsx','utf8');
  const css=readFileSync('app/review-refinements.css','utf8');
  assert.match(quote,/aria-label="أهدني اقتباسًا"/);
  assert.match(quote,/Sparkles size=\{19\}/);
  assert.match(css,/\.sol-quote-trigger \{ width: 44px; height: 44px;/);
  assert.doesNotMatch(card,/<(?:header|footer) className="sol-id-/);
  assert.match(card,/format: \[85, 135\]/);
  assert.match(css,/grid-template-rows: auto minmax\(0, 1fr\) auto !important/);
  assert.match(css,/color: #f5d780 !important/);
});
test('Sham Cash support renders the exact supplied asset and copy-only account instructions', async () => {
  const crypto=await import('node:crypto');
  const image=readFileSync('public/sham-cash-donation.webp');
  assert.equal(crypto.createHash('sha256').update(image).digest('hex'),'939c7f497b5d3085b0e99ab4dd7d38f252da4babff2d2d080225d554924f16c6');
  const support=readFileSync('components/DonationSupport.tsx','utf8');
  assert.match(support,/c8f354fe1fcddae09308546154bdfcc8/);
  assert.match(support,/علي حسين الديوب/);
  assert.match(support,/navigator\.clipboard\.writeText\(account\)/);
  assert.match(support,/readOnly value=\{account\}/);
  assert.doesNotMatch(support,/\bfetch\(|<form|type="submit"/);
  const home=readFileSync('app/page.tsx','utf8');
  assert.ok(home.indexOf('<DonationSupport/>')>home.indexOf('final-cta'));
  assert.match(readFileSync('components/Footer.tsx','utf8'),/href="\/#support"/);
});
