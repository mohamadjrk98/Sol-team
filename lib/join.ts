import type { JoinInput } from './validation';

export const JOIN_GENERIC_OK =
  'استلمنا طلبك وسنتواصل معك بعد مراجعته. إن كان لديك طلب سابق بالبريد نفسه فسيبقى كما هو دون تغيير.';

type InsertResult = { error: { code?: string; message?: string } | null };
export type JoinInserter = (row: JoinInput) => PromiseLike<InsertResult>;

export type SaveOutcome = { kind: 'saved' } | { kind: 'duplicate' } | { kind: 'failed' };

/**
 * INSERT only. Never upsert: an existing row (status, admin notes, edits) must not be touched.
 * Unique violation (23505) is reported as 'duplicate' so the route can answer with the SAME
 * public message as a fresh save (no email-existence oracle).
 * `status` is intentionally not sent; the DB default ('new') applies.
 */
export async function saveApplication(insert: JoinInserter, row: JoinInput): Promise<SaveOutcome> {
  const { error } = await insert(row);
  if (!error) return { kind: 'saved' };
  if (error.code === '23505') return { kind: 'duplicate' };
  return { kind: 'failed' };
}
