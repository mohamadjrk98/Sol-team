/** Card identifiers retain the entire public slug; never truncate a person's name. */
export function memberId(positionRank: number | null | undefined, slug: string): string {
  return `SOL-${String(positionRank || 0).padStart(3, '0')}-${slug.toUpperCase()}`;
}
