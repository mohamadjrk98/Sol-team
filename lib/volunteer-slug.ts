/** Next may supply either raw Unicode or a percent-encoded route segment. */
export function normalizeVolunteerSlug(slug: string): string {
  try { return decodeURIComponent(slug); } catch { return slug; }
}

/** A new profile URL is derived from the final complete name, not a typing event. */
export function volunteerNameSlug(name: unknown): string {
  return String(name ?? '').normalize('NFC').trim().toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')
    .slice(0, 80).replace(/-+$/g, '');
}

/** Only an explicitly selected database row is editable; a slug match is never selection. */
export function volunteerEditIdentity(input: unknown): { id: string; slug: string } | null {
  if (!input || typeof input !== 'object') return null;
  const { id, slug } = input as { id?: unknown; slug?: unknown };
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  if (typeof slug !== 'string' || !slug || slug.length > 180) return null;
  return { id, slug };
}
