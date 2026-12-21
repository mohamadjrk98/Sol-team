import { randomUUID } from 'node:crypto';
import { volunteerNameSlug } from './volunteer-slug';

/** Retry only duplicate inserts; never turn a creation into an update. */
export async function insertUniqueVolunteer<T extends { code?: string }>(
  fullName: string, insert: (slug: string) => PromiseLike<{ error: T | null }>,
  suffix: () => string = () => randomUUID().slice(0, 8)
): Promise<{ slug: string; error: null } | { slug: null; error: T; conflict: boolean }> {
  const base = volunteerNameSlug(fullName) || 'volunteer';
  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = attempt === 0 && base !== 'volunteer' ? base : base.slice(0, 68).replace(/-+$/g, '') + '-' + suffix();
    const { error } = await insert(slug);
    if (!error) return { slug, error: null };
    if (error.code !== '23505' || attempt === 3) return { slug: null, error, conflict: error.code === '23505' };
  }
  throw new Error('Unreachable');
}
