import { revalidatePath } from 'next/cache';

/** Make a member change visible to new visitors immediately (no rebuild). */
export function revalidateVolunteer(slug: string) {
  for (const p of ['/', '/volunteers', `/volunteers/${slug}`, `/volunteers/${slug}/card`, '/star-vote', '/transparency', '/impact', '/organization'])
    revalidatePath(p);
}
