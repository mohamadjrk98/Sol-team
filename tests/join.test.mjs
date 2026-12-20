// Run: node --test tests/   (Node >= 22.18 strips TypeScript types natively)
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateJoin, normalizePhone, parseAge, normalizeDigits } from '../lib/validation.ts';
import { saveApplication } from '../lib/join.ts';
import { rateLimit } from '../lib/rate-limit.ts';

const base = { full_name: 'أحمد محمد علي', email: 'A@Example.com ', phone: '0988 260 910', age: '', motivation: 'أريد المساهمة في الأعمال الميدانية', city: 'مصياف' };

test('digits: arabic-indic and persian are normalized', () => {
  assert.equal(normalizeDigits('٠٩٨٨٢٦٠٩١٠'), '0988260910');
  assert.equal(normalizeDigits('۰۹۸۸'), '0988');
});
test('phone: accepts local, international, arabic digits, bidi marks', () => {
  for (const [raw, want] of [['0988 260 910', '0988260910'], ['+963 988-260-910', '+963988260910'], ['00963988260910', '+963988260910'], ['٠٩٨٨٢٦٠٩١٠', '0988260910'], ['\u200e+963988260910', '+963988260910']])
    assert.deepEqual(normalizePhone(raw), { ok: true, value: want }, raw);
});
test('phone: rejects letters, too short, too long, empty', () => {
  for (const raw of ['abcdefghij', '0988abc910', '123456', '1'.repeat(16), '', '++963988260910', '0988 26x 910'])
    assert.equal(normalizePhone(raw).ok, false, raw);
});
test('age: optional, integer only, range 12..80', () => {
  assert.deepEqual(parseAge(''), { ok: true, value: null });
  assert.deepEqual(parseAge(undefined), { ok: true, value: null });
  assert.deepEqual(parseAge('٢٥'), { ok: true, value: 25 });
  for (const bad of ['11', '81', '0', '-5', '25.5', '1e2', 'abc', '١٢٣٤']) assert.equal(parseAge(bad).ok, false, bad);
});
test('validateJoin: normalizes email/phone, age null', () => {
  const r = validateJoin(base);
  assert.equal(r.ok, true);
  assert.equal(r.data.email, 'a@example.com');
  assert.equal(r.data.phone, '0988260910');
  assert.equal(r.data.age, null);
});
test('validateJoin: field-level errors and length caps', () => {
  assert.equal(validateJoin({ ...base, phone: 'abc' }).field, 'phone');
  assert.equal(validateJoin({ ...base, age: '9' }).field, 'age');
  assert.equal(validateJoin({ ...base, email: 'nope' }).field, 'email');
  assert.equal(validateJoin({ ...base, motivation: 'قصير' }).field, 'motivation');
  assert.equal(validateJoin({ ...base, motivation: 'ن'.repeat(2001) }).field, 'motivation');
  assert.equal(validateJoin({ ...base, city: 'م'.repeat(101) }).field, 'city');
  assert.equal(validateJoin(null).ok, false);
  assert.equal(validateJoin('x').ok, false);
});
test('saveApplication: insert only; 23505 => duplicate; other => failed; existing row untouched', async () => {
  const db = new Map(); // simulates UNIQUE(lower(email)); keeps the ORIGINAL row
  const calls = [];
  const insert = async (row) => { calls.push(row); if (db.has(row.email)) return { error: { code: '23505' } }; db.set(row.email, { ...row }); return { error: null }; };
  const first = validateJoin(base).data;
  const second = { ...first, full_name: 'اسم مختلف تماماً' };
  assert.deepEqual(await saveApplication(insert, first), { kind: 'saved' });
  db.get(first.email).status = 'accepted'; // admin reviewed it
  assert.deepEqual(await saveApplication(insert, second), { kind: 'duplicate' });
  assert.equal(db.get(first.email).full_name, first.full_name);
  assert.equal(db.get(first.email).status, 'accepted');
  assert.ok(calls.every((c) => !('status' in c)), 'status must never be sent by the public route');
  assert.deepEqual(await saveApplication(async () => ({ error: { code: '08006' } }), first), { kind: 'failed' });
});
test('saveApplication: two concurrent identical submits => exactly one saved', async () => {
  // Atomic like a real unique index: the check-and-add happens in one synchronous step.
  const seen = new Set();
  const insert = async (r) => { await Promise.resolve(); if (seen.has(r.email)) return { error: { code: '23505' } }; seen.add(r.email); return { error: null }; };
  const row = validateJoin(base).data;
  const out = await Promise.all([saveApplication(insert, row), saveApplication(insert, row)]);
  assert.deepEqual(out.map((o) => o.kind).sort(), ['duplicate', 'saved']);
});
test('rateLimit: allows N then blocks, window expires', () => {
  const t = 1_000_000;
  assert.equal(rateLimit('k', 2, 1000, t), true);
  assert.equal(rateLimit('k', 2, 1000, t + 1), true);
  assert.equal(rateLimit('k', 2, 1000, t + 2), false);
  assert.equal(rateLimit('k', 2, 1000, t + 1500), true);
});
