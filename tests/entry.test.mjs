import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ENTRY_PASSWORD = 'correct-horse-battery';
process.env.ENTRY_SESSION_SECRET = 'x'.repeat(32);
const auth = await import('../lib/entry-auth.ts');
const { validateEntry, placementHints, slugify, splitList, LEVELS } = await import('../lib/volunteer-entry.ts');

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
  assert.equal(r.data.position_rank, LEVELS.coordinator.defaultRank);
  assert.equal(r.data.is_published, false, 'private by default');
  assert.ok(r.data.slug.length > 0);
});
test('entry: rejects bad input with the offending field', () => {
  const f = (o) => validateEntry({ ...good, ...o }).field;
  assert.equal(f({ full_name: 'ا' }), 'full_name');
  assert.equal(f({ hierarchy_level: 'king' }), 'hierarchy_level');
  assert.equal(f({ volunteer_status: 'x' }), 'volunteer_status');
  assert.equal(f({ team_name: 'فريق وهمي' }), 'team_name');
  assert.equal(f({ age: '5' }), 'age');
  assert.equal(f({ joined_date: '2025-13-40' }), 'joined_date');
  assert.equal(f({ position_rank: '0' }), 'position_rank');
  assert.equal(f({ avatar_url: 'javascript:alert(1)' }), 'avatar_url');
  assert.equal(f({ bio: 'x'.repeat(1501) }), 'bio');
  assert.equal(f({ skills: Array(31).fill('م').join('\n') }), 'skills');
});
test('entry: publishing/photo/card require documented consent', () => {
  for (const flag of ['is_published', 'photo_public', 'card_enabled'])
    assert.equal(validateEntry({ ...good, [flag]: true }).field, 'consent_confirmed', flag);
  const ok = validateEntry({ ...good, is_published: true, consent_confirmed: true, consent_note: 'شفهياً أمام الإدارة 1/2' });
  assert.equal(ok.ok, true);
  assert.ok(ok.data.consent_recorded_at);
  assert.equal(validateEntry({ ...good, show_age: true, show_location: true }).ok, true, 'age/location flags alone expose nothing');
});
test('entry: social_links/status-unrelated columns are never produced (edits cannot wipe them)', () => {
  const keys = Object.keys(validateEntry(good).data);
  for (const k of ['social_links', 'id', 'created_at', 'links_public']) assert.ok(!keys.includes(k), k);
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
  assert.equal(r.data.role, 'منسق');
  assert.equal(r.data.position_rank, 12);
  for (const d of ['2025-02-30', '2025-04-31', '0000-01-01'])
    assert.equal(validateEntry({ ...good, joined_date: d }).field, 'joined_date');
});
test('entry: rejects inherited enum keys, external protocol-relative images, invalid consent dates', () => {
  assert.equal(validateEntry({ ...good, hierarchy_level: 'constructor' }).field, 'hierarchy_level');
  assert.equal(validateEntry({ ...good, volunteer_status: 'toString' }).field, 'volunteer_status');
  assert.equal(validateEntry({ ...good, avatar_url: '//example.test/a.jpg' }).field, 'avatar_url');
  assert.equal(validateEntry({ ...good, consent_confirmed: true, consent_recorded_at: '2026-99-99T00:00:00Z' }).field, 'consent_confirmed');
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
