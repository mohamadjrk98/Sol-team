/** Display precedence for the board. Roles determine presentation order only,
 * not reporting relationships, privileges, or database values. */
type BoardMember = { role: string; full_name: string; position_rank?: number | null };

function normalizeBoardRole(role: string): string {
  return role.normalize('NFKC')
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06edـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ى/g, 'ي')
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const ROLE_ORDER = [
  { tier: 'chair', aliases: ['رئيس مجلس الإدارة', 'رئيس الإدارة', 'رئيس المجلس', 'رئيس الفريق', 'Chairperson', 'Chairman', 'Board Chair', 'President'] },
  { tier: 'deputy', aliases: ['نائب رئيس مجلس الإدارة', 'نائب رئيس الإدارة', 'نائب رئيس المجلس', 'نائب رئيس الفريق', 'Vice Chair', 'Vice President', 'Deputy Chair'] },
  { tier: 'governance', aliases: ['أمين السر', 'أمين سر', 'أمين سر المجلس', 'أمين سر مجلس الإدارة', 'سكرتير مجلس الإدارة', 'Secretary', 'Board Secretary'] },
  { tier: 'governance', aliases: ['المسؤول المالي', 'مسؤول مالي', 'مسؤول المالية', 'مسؤول الشؤون المالية', 'أمين الصندوق', 'أمين صندوق', 'Treasurer', 'Finance Officer'] },
  { tier: 'coordination', aliases: ['المنسق العام', 'منسق عام', 'منسق الفريق العام', 'المنسقة العامة', 'General Coordinator'] },
  { tier: 'operations', aliases: ['مسؤول موارد بشرية', 'مسؤول الموارد البشرية', 'مسؤولة الموارد البشرية', 'مسؤول الشؤون البشرية', 'Human Resources Officer', 'HR Officer'] },
  { tier: 'operations', aliases: ['مسؤول التقييم و المتابعة', 'مسؤول التقييم والمتابعة', 'مسؤول المتابعة والتقييم', 'مسؤول المتابعة و التقييم', 'مسؤولة التقييم والمتابعة', 'Monitoring and Evaluation Officer', 'M&E Officer'] },
  { tier: 'operations', aliases: ['مسؤول التبرعات', 'مسؤولة التبرعات', 'مسؤول جمع التبرعات', 'Fundraising Officer'] },
] as const;

const BOARD_TIERS = [
  { id: 'chair', label: 'رئاسة مجلس الإدارة', heading: false },
  { id: 'deputy', label: 'نيابة رئاسة المجلس', heading: false },
  { id: 'governance', label: 'أمانة السر والشؤون المالية', heading: true },
  { id: 'coordination', label: 'التنسيق العام', heading: false },
  { id: 'operations', label: 'المسؤوليات الإدارية', heading: true },
  { id: 'other', label: 'بقية أعضاء مجلس الإدارة', heading: true },
] as const;

const aliasPriority = new Map<string, number>();
ROLE_ORDER.forEach((item, i) => item.aliases.forEach(alias => aliasPriority.set(normalizeBoardRole(alias), i)));

export function boardRolePriority(role: string): number {
  return aliasPriority.get(normalizeBoardRole(role || '')) ?? ROLE_ORDER.length;
}

function savedRank(member: BoardMember): number {
  const rank = member.position_rank;
  return typeof rank === 'number' && Number.isFinite(rank) ? rank : 999;
}

export function sortBoardMembers<T extends BoardMember>(members: readonly T[]): T[] {
  return [...members].sort((a, b) =>
    boardRolePriority(a.role) - boardRolePriority(b.role) ||
    savedRank(a) - savedRank(b) ||
    a.full_name.localeCompare(b.full_name, 'ar')
  );
}

export function groupBoardMembers<T extends BoardMember>(members: readonly T[]) {
  const ordered = sortBoardMembers(members);
  return BOARD_TIERS.map(tier => ({
    ...tier,
    members: ordered.filter(member => (ROLE_ORDER[boardRolePriority(member.role)]?.tier ?? 'other') === tier.id),
  })).filter(tier => tier.members.length > 0);
}
