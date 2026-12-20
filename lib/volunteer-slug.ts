/** Next may supply either raw Unicode or a percent-encoded route segment. */
export function normalizeVolunteerSlug(slug: string): string {
  try { return decodeURIComponent(slug); } catch { return slug; }
}
