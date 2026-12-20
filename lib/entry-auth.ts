import crypto from 'crypto';

// Standalone "team entry" form: its OWN password and session, independent from /admin.
// Fail-closed: with ENTRY_PASSWORD / ENTRY_SESSION_SECRET missing or weak, nobody can log in.
export const ENTRY_COOKIE = 'sol_entry_session';
const SESSION_HOURS = 8;
export const ENTRY_SESSION_MAX_AGE = SESSION_HOURS * 60 * 60;

function password() { return process.env.ENTRY_PASSWORD || ''; }
function secret() { return process.env.ENTRY_SESSION_SECRET || ''; }

export function entryConfigured(): boolean {
  return password().length >= 8 && secret().length >= 16
    && password() !== process.env.ADMIN_PASSWORD
    && password() !== 'choose-a-long-unique-password'
    && secret() !== 'replace-with-another-long-random-secret'
    && secret() !== process.env.ADMIN_SESSION_SECRET;
}

function sign(value: string) {
  return crypto.createHmac('sha256', secret()).update('team-entry:' + value).digest('hex');
}

function safeEqual(a: string, b: string) {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb); // equal-length digests: no length leak
}

export function verifyEntryPassword(candidate: string): boolean {
  return entryConfigured() && safeEqual(candidate, password());
}

export function createEntryToken(now = Date.now()): string {
  const expires = String(now + SESSION_HOURS * 3600_000);
  return `${expires}.${sign(expires)}`;
}

export function verifyEntryToken(token?: string | null, now = Date.now()): boolean {
  if (!entryConfigured() || !token) return false;
  const [expiresRaw, signature, extra] = token.split('.');
  if (!expiresRaw || !signature || extra !== undefined) return false;
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires <= now) return false;
  return safeEqual(signature, sign(expiresRaw));
}

export function isEntryRequest(req: Request): boolean {
  const cookie = req.headers.get('cookie') || '';
  const m = cookie.match(new RegExp(`(?:^|;\\s*)${ENTRY_COOKIE}=([^;]+)`));
  try { return verifyEntryToken(m ? decodeURIComponent(m[1]) : null); } catch { return false; }
}
