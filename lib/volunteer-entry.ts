// Validation + placement rules for the standalone volunteer entry form.
// Fields mirror exactly what the public volunteer cards/profile show (see components/VolunteerCard,
// app/volunteers/[slug]/page.tsx, components/MembershipCard).
import { cleanText, normalizeDigits, parseAge } from './validation';

export const LEVELS = {
  board: { label: 'إدارة', department: 'الإدارة', defaultRank: 1 },
  coordinator: { label: 'منسق', department: 'المنسقون', defaultRank: 10 },
  volunteer: { label: 'متطوع', department: 'المتطوعون', defaultRank: 30 }
} as const;
export type Level = keyof typeof LEVELS;

export const STATUSES = { active: 'نشط', vacation: 'إجازة', paused: 'معلّق', left: 'غادر', dismissed: 'تم فصله' } as const;
export const TEAMS = ['مكتب المؤثرات الإعلامية والتمكين البشري','فريق الدراسات العامة','فريق الخدمات الميدانية','فريق التبرعات','فريق الرصد', 'الفريق الميداني', 'الفريق الإعلامي', 'فريق التوعية'] as const;

export function slugify(input: unknown): string {
  return String(input ?? '')
    .trim().toLowerCase()
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function splitList(v: unknown): string[] {
  const raw = Array.isArray(v) ? v.map(String) : String(v ?? '').split(/[\n،,]/);
  return raw.map((x) => cleanText(x)).filter(Boolean);
}

export type EntryResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; field: string; error: string };

const URL_OK = /^(https:\/\/[^\s]+|\/(?!\/)[^\s]*)$/;

export function validateEntry(body: unknown): EntryResult {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const fail = (field: string, error: string): EntryResult => ({ ok: false, field, error });
  const text = (k: string, max: number) => cleanText(b[k]).slice(0, max + 1);

  const full_name = text('full_name', 100);
  if (full_name.length < 2 || full_name.length > 100) return fail('full_name', 'يرجى إدخال الاسم الكامل (حرفان على الأقل).');

  const level = String(b.hierarchy_level || 'volunteer') as Level;
  if (!Object.prototype.hasOwnProperty.call(LEVELS, level)) return fail('hierarchy_level', 'المستوى التنظيمي غير صحيح.');

  const teams = [...new Set(splitList(b.team_names ?? b.team_name))];
  if (teams.some(t=>!(TEAMS as readonly string[]).includes(t))) return fail('team_name', 'الفريق غير معروف.');
  const team_name = teams[0] || '';
  if (team_name && !(TEAMS as readonly string[]).includes(team_name)) return fail('team_name', 'الفريق غير معروف.');
  const location = text('location', 100);
  if (location.length > 100) return fail('location', 'الموقع طويل جداً.');

  const age = parseAge(b.age);
  if (!age.ok) return fail('age', 'العمر يجب أن يكون رقماً صحيحاً بين 12 و80 (أو اتركه فارغاً).');

  let joined_date: string | null = null;
  const jd = cleanText(b.joined_date);
  if (jd) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jd) || Number.isNaN(Date.parse(jd)) || new Date(jd).toISOString().slice(0, 10) !== jd || Number(jd.slice(0, 4)) < 2000 || Number(jd.slice(0, 4)) > 2100) return fail('joined_date', 'تاريخ الانضمام غير صحيح.');
    joined_date = jd;
  }
  let joined_year: number | null = joined_date ? Number(joined_date.slice(0, 4)) : null;
  if (!joined_date && cleanText(b.joined_year)) {
    const y = Number(normalizeDigits(cleanText(b.joined_year)));
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return fail('joined_year', 'سنة الانضمام غير صحيحة.');
    joined_year = y;
  }

  const avatar_url = cleanText(b.avatar_url);
  if (avatar_url && (!URL_OK.test(avatar_url) || avatar_url.length > 500)) return fail('avatar_url', 'رابط الصورة غير صحيح.');

  const bio = String(b.bio ?? '').trim();
  const motivation = String(b.motivation ?? '').trim();
  if (bio.length > 1500) return fail('bio', 'النبذة طويلة جداً (الحد 1500 حرف).');
  if (motivation.length > 1500) return fail('motivation', 'نص الدافع طويل جداً (الحد 1500 حرف).');

  const lists: Record<string, string[]> = {};
  for (const [k, label] of [['skills', 'المهارات'], ['achievements', 'الإنجازات'], ['works', 'الأعمال'], ['certificates', 'الشهادات']] as const) {
    const items = splitList(b[k]);
    if (items.length > 30 || items.some((i) => i.length > 200)) return fail(k, `«${label}»: بحد أقصى 30 بنداً وكل بند حتى 200 حرف.`);
    lists[k] = items;
  }

  return {
    ok: true,
    data: {
      full_name, hierarchy_level: level, department: LEVELS[level].department,
      team_name: team_name || null, team_names: teams,
      joined_year, joined_date, location: location || null, age: age.value,
      avatar_url: avatar_url || null, bio: bio || null, motivation: motivation || null,
      ...lists
    }
  };
}

/** Only server-derived defaults are used for hidden fields and publication. */
export function newEntryPayload(data: Record<string, unknown>, slug: string, now: string) {
  const level = LEVELS[data.hierarchy_level as Level];
  return {
    ...data, slug, role: level.label, position_rank: level.defaultRank,
    volunteer_status: 'active', is_featured: false,
    is_published: true, card_enabled: true, photo_public: Boolean(data.avatar_url),
    show_age: false, show_location: Boolean(data.location),
    entry_published_at: now
  };
}

type ExistingEntry = {
  hierarchy_level: string; role: string; position_rank: number; volunteer_status: string;
  is_published: boolean; card_enabled: boolean; photo_public: boolean;
  show_location: boolean; avatar_url: string | null; location: string | null;
};

/** Never erase fields hidden from the simplified form or revive a dismissed member.
 *  Preserve the visibility of an unchanged photo/location that was explicitly hidden.
 */
export function editEntryPayload(data: Record<string, unknown>, current: ExistingEntry, now: string) {
  const level = LEVELS[data.hierarchy_level as Level];
  const levelChanged = data.hierarchy_level !== current.hierarchy_level;
  const publish = current.volunteer_status !== 'dismissed';
  return {
    ...data,
    role: levelChanged ? level.label : current.role,
    position_rank: levelChanged ? level.defaultRank : current.position_rank,
    is_published: publish,
    card_enabled: publish,
    photo_public: publish && Boolean(data.avatar_url) && (data.avatar_url !== current.avatar_url || current.photo_public),
    show_location: Boolean(data.location) && (data.location !== current.location || current.show_location),
    entry_published_at: publish ? now : null
  };
}

/** Plain-language answer to "where will this member appear on the main site?" */
export function placementHints(d: {
  hierarchy_level: string; team_name?: string | null; is_featured?: boolean; is_published?: boolean;
  card_enabled?: boolean; volunteer_status?: string; position_rank?: number | null;
}): string[] {
  const out: string[] = [];
  if (d.volunteer_status === 'dismissed') return ['حالة «تم فصله»: لن يظهر في الموقع إطلاقاً مهما كانت إعدادات النشر.'];
  if (!d.is_published) out.push('غير منشور: لن تظهر صفحته في الموقع (يمكن مع ذلك تفعيل البطاقة وحدها).');
  else {
    const lvl = LEVELS[d.hierarchy_level as Level];
    out.push(`صفحة «فريقنا» /volunteers ضمن ${lvl ? lvl.label : 'المتطوعين'}${d.team_name ? ' — ' + d.team_name : ''}، بالترتيب ${d.position_rank ?? '—'}.`);
    if (d.is_featured) out.push('الصفحة الرئيسية: ضمن المتطوعين البارزين (أول 6 بالترتيب).');
    out.push('صفحة التصويت لنجم الأسبوع' + (d.volunteer_status === 'active' ? '.' : ' (للأعضاء النشطين فقط، وهذا العضو غير نشط).'));
  }
  if (d.card_enabled) out.push('بطاقة العضوية متاحة على /volunteers/…/card.');
  return out;
}
