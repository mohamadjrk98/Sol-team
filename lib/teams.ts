/** Single source of truth for the six operational teams (including vacant teams). */
export const TEAMS = [
  'الفريق الإعلامي',
  'فريق التوعية',
  'فريق الأرشيف الإلكتروني',
  'فريق الدراسات العامة',
  'فريق الخدمات الميدانية',
  'فريق التبرعات'
] as const;
export type TeamName = typeof TEAMS[number];

export const LEGACY_MEDIA_TEAM = 'مكتب المؤثرات الإعلامية والتمكين البشري';
const aliases = new Map<string, TeamName>([
  [LEGACY_MEDIA_TEAM, TEAMS[0]],
  ['فريق الرصد', TEAMS[3]],
  ['الفريق الميداني', TEAMS[4]]
]);

export function normalizeTeamName(value: string): string {
  const name = typeof value === 'string' ? value.trim() : '';
  return aliases.get(name) || name;
}
export function normalizeTeamNames(values: readonly string[]): string[] {
  return [...new Set(values.map(normalizeTeamName).filter(Boolean))];
}
export function normalizeTeamRole(value: string): string {
  return value.replaceAll(LEGACY_MEDIA_TEAM, TEAMS[0]);
}

export const TEAM_DESCRIPTIONS: Record<TeamName, string> = {
  'الفريق الإعلامي': 'يتولى الإعلام والتوثيق وإنتاج المحتوى وتغطية أنشطة الفريق ونشر أخباره.',
  'فريق التوعية': 'يُعِدّ وينفّذ برامج التوعية المجتمعية والتدريب وتنمية المهارات.',
  'فريق الأرشيف الإلكتروني': 'ينظّم ويحفظ السجلات والوثائق والصور والمواد الرقمية للفريق ويسهّل الرجوع إليها.',
  'فريق الدراسات العامة': 'يتولى الرصد وجمع المعلومات ودراسة الاحتياجات والملاحظات وإعداد الدراسات والتوصيات.',
  'فريق الخدمات الميدانية': 'ينفذ الحملات والأنشطة والخدمات على الأرض ويتابع التجهيزات واللوجستيات.',
  'فريق التبرعات': 'يتابع مبادرات التبرع وتنظيمها وتنسيق الموارد المخصصة لدعم أنشطة الفريق.'
};
