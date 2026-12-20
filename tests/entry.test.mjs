import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ENTRY_PASSWORD = 'correct-horse-battery';
process.env.ENTRY_SESSION_SECRET = 'x'.repeat(32);
const auth = await import('../lib/entry-auth.ts');
const { validateEntry, newEntryPayload, editEntryPayload, placementHints, slugify, splitList, LEVELS } = await import('../lib/volunteer-entry.ts');

const good = { full_name: 'سارة أحمد', hierarchy_level: 'coordinator', team_name: 'الفريق الإعلامي', role: 'منسقة المحتوى', joined_date: '2025-01-25', age: '٢٤', skills: 'تصوير\nكتابة، تصميم', is_featured: true };

test('auth: password check is exact and fail-closed when unconfigured', () => {
  assert.equal(auth.entryConfigured(), true);
  assert.equal(auth.verifyEntryPassword('correct-horse-battery'), true);
  for (const bad of ['', 'sol.', 'correct-horse-batter', 'correct-horse-batteryX']) assert.equal(auth.verifyEntryPassword(bad), false, bad);
});
test('auth: token valid, expires, and tamper-proof', () => {
  const t = auth.createEntryToken(1_000);
  assert.equal(auth.verifyEntryToken(t, 2_000), true);
  assert.equal(auth.verifyEntryToken(t, 1_000 + 9 * 3600_000), false);
  const [exp, sig] = t.split('.');
  assert.equal(auth.verifyEntryToken(`${Number(exp) + 99999999}.${sig}`, 2_000), false);
  assert.equal(auth.verifyEntryToken(undefined), false);
  assert.equal(auth.verifyEntryToken('garbage'), false);
});
test('auth: missing/weak env => nobody can log in or hold a session', async () => {
  const saved = { ...process.env };
  const t = auth.createEntryToken();
  process.env.ENTRY_PASSWORD = '';
  assert.equal(auth.entryConfigured(), false);
  assert.equal(auth.verifyEntryPassword(''), false);
  assert.equal(auth.verifyEntryToken(t), false);
  process.env.ENTRY_PASSWORD = 'short'; assert.equal(auth.entryConfigured(), false);
  Object.assign(process.env, saved);
});
test('auth: request cookie parsing', () => {
  const t = auth.createEntryToken();
  assert.equal(auth.isEntryRequest(new Request('http://x', { headers: { cookie: `a=1; ${auth.ENTRY_COOKIE}=${encodeURIComponent(t)}` } })), true);
  assert.equal(auth.isEntryRequest(new Request('http://x')), false);
  assert.equal(auth.isEntryRequest(new Request('http://x', { headers: { cookie: 'sol_admin_session=' + t } })), false, 'admin cookie must not grant entry access');
});
test('entry: valid member -> department derived from level, year from date, lists split', () => {
  const r = validateEntry(good);
  assert.equal(r.ok, true);
  assert.equal(r.data.department, 'المنسقون');
  assert.equal(r.data.joined_year, 2025);
  assert.equal(r.data.age, 24);
  assert.deepEqual(r.data.skills, ['تصوير', 'كتابة', 'تصميم']);
  const payload = newEntryPayload(r.data, 'test-member', '2026-12-20T12:00:00Z');
  assert.equal(payload.position_rank, LEVELS.coordinator.defaultRank);
  assert.equal(payload.role, 'منسق');
  assert.equal(payload.volunteer_status, 'active');
  assert.equal(payload.is_published, true);
  assert.equal(payload.card_enabled, true);
  assert.equal(payload.show_age, false);
  assert.equal(payload.slug, 'test-member');
});
test('entry: rejects bad input with the offending field', () => {
  const f = (o) => validateEntry({ ...good, ...o }).field;
  assert.equal(f({ full_name: 'ا' }), 'full_name');
  assert.equal(f({ hierarchy_level: 'king' }), 'hierarchy_level');
  assert.equal(f({ team_name: 'فريق وهمي' }), 'team_name');
  assert.equal(f({ age: '5' }), 'age');
  assert.equal(f({ joined_date: '2025-13-40' }), 'joined_date');
  assert.equal(f({ avatar_url: 'javascript:alert(1)' }), 'avatar_url');
  assert.equal(f({ bio: 'x'.repeat(1501) }), 'bio');
  assert.equal(f({ skills: Array(31).fill('م').join('\n') }), 'skills');
});
test('entry: direct publication is server-derived, with no fabricated consent', () => {
  const v = validateEntry({...good, avatar_url: 'https://example.test/a.jpg', location: 'City',
    slug: 'forbidden', role: 'inject', position_rank: 1, volunteer_status: 'dismissed', consent_confirmed: true,
    consent_recorded_at: 'invented', entry_published_at: 'invented', is_published: false, show_age: true,
    links_public: true, exit_reason: 'secret', specialization: 'not editable'});
  assert.equal(v.ok, true);
  const p = newEntryPayload(v.data, 'generated-link', '2026-12-20T12:00:00Z');
  assert.equal(p.photo_public, true);
  assert.equal(p.show_location, true);
  assert.equal(p.card_enabled, true);
  assert.equal(p.is_published, true);
  assert.equal(p.show_age, false);
  assert.equal(p.entry_published_at, '2026-12-20T12:00:00Z');
  assert.equal(p.slug, 'generated-link');
  assert.equal(p.role, 'منسق');
  assert.equal(p.volunteer_status, 'active');
  assert.equal(p.position_rank, 10);
  for (const k of ['consent_recorded_at','consent_note','legacy_public','links_public','social_links','exit_reason','specialization','id','created_at'])
    assert.ok(!Object.hasOwn(p,k), k);
});
test('entry: existing member keeps administrative and private fields', () => {
  const current = { hierarchy_level:'coordinator', role:'منسقة الإعلام', position_rank:47,
    volunteer_status:'active', is_published:true, card_enabled:true, photo_public:false,
    show_location:false, avatar_url:'https://example.test/a.jpg', location:'City' };
  const data = validateEntry({...good, avatar_url:current.avatar_url, location:current.location}).data;
  const p = editEntryPayload(data,current,'2026-12-20T12:00:00Z');
  assert.equal(p.is_published,true);
  assert.equal(p.role,current.role);
  assert.equal(p.position_rank,current.position_rank);
  assert.equal(p.photo_public,false);
  assert.equal(p.show_location,false);
  for (const k of ['slug','volunteer_status','specialization','is_featured','exit_reason','show_age','social_links','consent_recorded_at'])
    assert.ok(!Object.hasOwn(p,k), k);
  const changed = editEntryPayload({...data,hierarchy_level:'board'},current,'2026-12-20T12:00:00Z');
  assert.equal(changed.role,'إدارة');
  assert.equal(changed.position_rank,1);
});
test('entry: a dismissed member is not restored or republished', () => {
  const data = validateEntry(good).data;
  const p = editEntryPayload(data,{hierarchy_level:'coordinator',role:'منسق',position_rank:10,volunteer_status:'dismissed',
    is_published:false,card_enabled:false,photo_public:false,show_location:false,avatar_url:null,location:null},'2026-12-20T12:00:00Z');
  assert.equal(p.is_published,false);
  assert.equal(p.card_enabled,false);
  assert.equal(p.entry_published_at,null);
});
test('slugify / splitList', () => {
  assert.equal(slugify('  Sara  Ahmad! '), 'sara-ahmad');
  assert.equal(slugify('سارة أحمد'), 'سارة-أحمد');
  assert.deepEqual(splitList('a،b\n\n c ,d'), ['a', 'b', 'c', 'd']);
});
test('placement hints explain where the member appears', () => {
  const h = placementHints({ hierarchy_level: 'coordinator', team_name: 'الفريق الإعلامي', is_featured: true, is_published: true, volunteer_status: 'active', card_enabled: true, position_rank: 10 });
  assert.ok(h.some((x) => x.includes('/volunteers')) && h.some((x) => x.includes('الرئيسية')) && h.some((x) => x.includes('/card')));
  assert.ok(placementHints({ hierarchy_level: 'volunteer', is_published: false })[0].includes('غير منشور'));
  assert.ok(placementHints({ hierarchy_level: 'volunteer', is_published: true, volunteer_status: 'dismissed' })[0].includes('إطلاقاً'));
});

test('entry: blank role has schema-compatible fallback and invalid calendar dates are rejected', () => {
  const r = validateEntry({ ...good, role: '', position_rank: '١٢' });
  assert.equal(r.ok, true);
  const p = newEntryPayload(r.data,'test-member','2026-12-20T12:00:00Z');
  assert.equal(p.role, 'منسق');
  assert.equal(p.position_rank, 10);
  for (const d of ['2025-02-30', '2025-04-31', '0000-01-01'])
    assert.equal(validateEntry({ ...good, joined_date: d }).field, 'joined_date');
});
test('entry: rejects inherited enum keys and external protocol-relative images', () => {
  assert.equal(validateEntry({ ...good, hierarchy_level: 'constructor' }).field, 'hierarchy_level');
  assert.equal(validateEntry({ ...good, avatar_url: '//example.test/a.jpg' }).field, 'avatar_url');
});
test('entry: malformed cookies and suffix tokens fail closed', () => {
  assert.equal(auth.isEntryRequest(new Request('http://x', { headers: { cookie: auth.ENTRY_COOKIE + '=%E0%A4%A' } })), false);
  assert.equal(auth.verifyEntryToken(auth.createEntryToken() + '.junk'), false);
});
test('entry: password and session secret cannot match admin settings', () => {
  const old = process.env.ADMIN_PASSWORD; const secret = process.env.ADMIN_SESSION_SECRET;
  try {
    process.env.ADMIN_PASSWORD = process.env.ENTRY_PASSWORD;
    assert.equal(auth.entryConfigured(), false);
    delete process.env.ADMIN_PASSWORD;
    process.env.ADMIN_SESSION_SECRET = process.env.ENTRY_SESSION_SECRET;
    assert.equal(auth.entryConfigured(), false);
  } finally {
    if (old === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = old;
    if (secret === undefined) delete process.env.ADMIN_SESSION_SECRET; else process.env.ADMIN_SESSION_SECRET = secret;
  }
});
test('admin: missing settings do not authorize a default password or session', async () => {
  const admin = await import('../lib/admin-auth.ts');
  const saved = Object.fromEntries(['ADMIN_PASSWORD','ADMIN_SESSION_SECRET','SUPABASE_SERVICE_ROLE_KEY'].map(k => [k, process.env[k]]));
  try {
    for (const k of Object.keys(saved)) delete process.env[k];
    assert.equal(admin.verifyAdminPassword('sol.'), false);
    assert.equal(admin.verifyAdminSessionToken(admin.createAdminSessionToken()), false);
    process.env.ADMIN_PASSWORD = 'fixture-admin-strong';
    process.env.ADMIN_SESSION_SECRET = 'y'.repeat(32);
    assert.equal(admin.verifyAdminPassword('fixture-admin-strong'), true);
    assert.equal(admin.verifyAdminSessionToken(admin.createAdminSessionToken()), true);
  } finally {
    for (const [k,v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k]=v;
  }
});
