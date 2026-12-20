import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { normalizeVolunteerSlug } from '../lib/volunteer-slug.ts';
import { MAX_VOLUNTEER_IMAGE_BYTES, SAFE_IMAGE_UPLOAD_BYTES, volunteerImageError } from '../lib/volunteer-image.ts';
import * as auth from '../lib/admin-auth.ts';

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
