// Static guard: public code must not read private columns or the base volunteers table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.(ts|tsx)$/.test(f)) out.push(p);
  }
  return out;
}
const publicFiles = [...walk('app'), ...walk('components'), 'lib/supabase.ts']
  // Admin-only surfaces (behind a password) are exempt: /admin, /team-entry and its component.
  .filter((f) => !f.startsWith(join('app', 'admin')) && !f.startsWith(join('app', 'api')) && !f.startsWith(join('app', 'team-entry')) && f !== join('components', 'TeamEntry.tsx'));

test('public pages/components never reference exit_reason (except the defensive strip in lib/supabase.ts)', () => {
  for (const f of publicFiles) {
    const src = readFileSync(f, 'utf8');
    if (f === 'lib/supabase.ts') { assert.ok(!/exit_reason(?!: _drop)/.test(src), f); continue; }
    assert.ok(!src.includes('exit_reason'), `${f} references exit_reason`);
  }
});
test('public reads never touch the base volunteers table', () => {
  const src = readFileSync('lib/supabase.ts', 'utf8');
  assert.ok(!/from\('volunteers'\)/.test(src));
  assert.ok(/from\('public_volunteers'\)/.test(src) && /from\('public_member_cards'\)/.test(src));
  assert.ok(!/select\('\*'\)/.test(src.slice(src.indexOf('getVolunteers'), src.indexOf('function normalizeInitiative'))));
});
test('no public insert path for join applications', () => {
  const route = readFileSync('app/api/join/route.ts', 'utf8');
  assert.ok(!route.includes('upsert') && !route.includes('supabase.from') && route.includes('.insert('));
  const mig = readFileSync('supabase/migrations/002_join_applications_hardening.sql', 'utf8');
  assert.ok(/drop policy if exists "Public can submit join applications"/.test(mig));
});
test('service worker never caches member pages and cache version was bumped', () => {
  const sw = readFileSync('public/sw.js', 'utf8');
  assert.ok(sw.includes("startsWith('/volunteers/')") && sw.includes('sol-team-public-v5'));
});

test('every team-entry API handler checks the entry session before touching data', () => {
  for (const f of ['volunteers', 'upload']) {
    const src = readFileSync(`app/api/team-entry/${f}/route.ts`, 'utf8');
    const handlers = src.match(/export async function (GET|POST|PUT|DELETE)/g) || [];
    const guards = src.match(/if \(!isEntryRequest\(req\)\)/g) || [];
    assert.equal(guards.length, handlers.length, `${f}: ${handlers.length} handlers, ${guards.length} guards`);
  }
  const volunteers = readFileSync('app/api/team-entry/volunteers/route.ts', 'utf8');
  assert.ok(!volunteers.includes('upsert') && !volunteers.includes('.delete('), 'entry form must never upsert or delete');
});
test('team-entry page is unlinked and noindex', () => {
  for (const f of [...walk('components'), ...walk('app')].filter((x) => !x.includes('team-entry') && !x.includes('TeamEntry') && x !== join('components', 'SiteChrome.tsx')))
    assert.ok(!readFileSync(f, 'utf8').includes('/team-entry'), `${f} links to /team-entry`);
  assert.ok(readFileSync('app/team-entry/page.tsx', 'utf8').includes('index: false'));
});

test('legacy visibility is not an accepted input and edits retire the exemption', () => {
  const validator = readFileSync('lib/volunteer-entry.ts', 'utf8');
  assert.ok(!validator.includes('legacy_public'));
  const entry = readFileSync('app/api/team-entry/volunteers/route.ts', 'utf8');
  assert.ok(entry.includes('legacy_public: Boolean(current.legacy_public'));
  const admin = readFileSync('app/api/admin/volunteers/route.ts', 'utf8');
  assert.ok(admin.includes('legacy_public:false'));
  const mig = readFileSync('supabase/migrations/001_volunteer_privacy.sql', 'utf8');
  assert.ok(mig.includes('guard_legacy_volunteer_visibility'));
  const lockdown = readFileSync('supabase/migrations/003_volunteer_privacy_lockdown.sql', 'utf8');
  assert.ok(lockdown.includes('revoke all on table public.volunteers from anon, authenticated, public'));
});

test('simplified form hides administrative fields and uses collapsed optional details', () => {
  const ui = readFileSync('components/TeamEntry.tsx', 'utf8');
  for (const k of ['role','position_rank','volunteer_status','specialization','exit_reason','consent_confirmed','is_published','slug'])
    assert.ok(!ui.includes("text('"+k+"')") && !ui.includes('name="'+k+'"'), k);
  assert.ok(ui.includes('<details') && ui.includes('عرض المزيد') && ui.includes('حفظ ونشر'));
  const mig = readFileSync('supabase/migrations/004_team_entry_direct_publication.sql','utf8');
  assert.ok(mig.includes('entry_published_at is not null and is_published and not links_public'));
  assert.ok(!/grant select/i.test(mig),'direct publication does not loosen public grants');
});
