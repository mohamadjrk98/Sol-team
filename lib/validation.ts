import { normalizeTeamName } from './teams';
// Shared by the join form (browser) and /api/join (server). Keep this file dependency-free.

export const AGE_MIN = 12;
export const AGE_MAX = 80;

export const LIMITS = {
  full_name: { min: 3, max: 100 },
  email: { max: 254 },
  city: { max: 100 },
  specialization: { max: 100 },
  preferred_team: { max: 60 },
  motivation: { min: 15, max: 2000 },
  availability: { max: 200 },
  experience: { max: 2000 }
} as const;

/** Arabic-Indic (٠-٩) and Persian (۰-۹) digits -> ASCII digits. */
export function normalizeDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** Trim, drop control / bidi-mark characters, collapse whitespace. */
export function cleanText(input: unknown): string {
  return String(input ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

export type PhoneResult = { ok: true; value: string } | { ok: false };

/** Accepts +963 988 260 910, 00963-988-260-910, 0988260910, ٠٩٨٨٢٦٠٩١٠ ... Rejects letters. */
export function normalizePhone(raw: unknown): PhoneResult {
  let s = normalizeDigits(cleanText(raw));
  s = s.replace(/[\s().\-]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  return /^\+?\d{7,15}$/.test(s) ? { ok: true, value: s } : { ok: false };
}

export type AgeResult = { ok: true; value: number | null } | { ok: false };

/** Empty -> null (optional). Otherwise an integer within [AGE_MIN, AGE_MAX]. */
export function parseAge(raw: unknown): AgeResult {
  const s = normalizeDigits(cleanText(raw));
  if (s === '') return { ok: true, value: null };
  if (!/^\d{1,3}$/.test(s)) return { ok: false };
  const n = Number(s);
  return n >= AGE_MIN && n <= AGE_MAX ? { ok: true, value: n } : { ok: false };
}

export type JoinInput = {
  email: string;
  full_name: string;
  phone: string;
  age: number | null;
  city: string;
  specialization: string;
  preferred_team: string;
  motivation: string;
  availability: string;
  experience: string;
};

export type JoinValidation =
  | { ok: true; data: JoinInput }
  | { ok: false; field: string; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateJoin(body: unknown): JoinValidation {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const fail = (field: string, error: string): JoinValidation => ({ ok: false, field, error });

  const full_name = cleanText(b.full_name);
  if (full_name.length < LIMITS.full_name.min || full_name.length > LIMITS.full_name.max)
    return fail('full_name', 'يرجى إدخال الاسم الكامل بشكل صحيح.');

  const email = cleanText(b.email).toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > LIMITS.email.max)
    return fail('email', 'يرجى إدخال بريد إلكتروني صحيح.');

  const phone = normalizePhone(b.phone);
  if (!phone.ok) return fail('phone', 'يرجى إدخال رقم هاتف صحيح (أرقام فقط، ويمكن أن يبدأ بـ +).');

  const age = parseAge(b.age);
  if (!age.ok) return fail('age', `العمر يجب أن يكون رقماً صحيحاً بين ${AGE_MIN} و${AGE_MAX}.`);

  const motivation = cleanText(b.motivation);
  if (motivation.length < LIMITS.motivation.min)
    return fail('motivation', 'اكتب سبب التطوع بشكل أوضح (15 حرفاً على الأقل).');
  if (motivation.length > LIMITS.motivation.max) return fail('motivation', 'نص سبب التطوع طويل جداً.');

  const optionalFields = [
    ['city', 'المدينة'],
    ['specialization', 'الاختصاص'],
    ['preferred_team', 'الفريق المفضل'],
    ['availability', 'أوقات التفرغ'],
    ['experience', 'الخبرات']
  ] as const;
  const opt: Record<string, string> = {};
  for (const [key, label] of optionalFields) {
    const v = cleanText(b[key]);
    if (v.length > LIMITS[key].max) return fail(key, `حقل «${label}» طويل جداً.`);
    opt[key] = v;
  }

  return {
    ok: true,
    data: {
      email,
      full_name,
      phone: phone.value,
      age: age.value,
      city: opt.city,
      specialization: opt.specialization,
      preferred_team: normalizeTeamName(opt.preferred_team),
      motivation,
      availability: opt.availability,
      experience: opt.experience
    }
  };
}
