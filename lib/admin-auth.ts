import crypto from 'crypto';

export const ADMIN_COOKIE = 'sol_admin_session';
export const ADMIN_DEVICE_COOKIE = 'sol_admin_trusted_device';
export const ADMIN_DEVICE_MAX_AGE = 7 * 24 * 60 * 60;
const SESSION_HOURS = 12;

function adminPassword() {
  return process.env.ADMIN_PASSWORD || '';
}

function signingSecret() {
  return process.env.ADMIN_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

export function adminConfigured() {
  return adminPassword().length >= 8 && adminPassword() !== 'choose-a-long-admin-password'
    && signingSecret().length >= 16 && signingSecret() !== 'replace-with-a-long-random-secret';
}

function sign(value: string) {
  return crypto.createHmac('sha256', signingSecret()).update(value).digest('hex');
}

function safeEqual(a: string, b: string) {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}

export function verifyAdminPassword(password: string) {
  return adminConfigured() && safeEqual(password, adminPassword());
}

function signSession(payload: string) {
  return sign('admin-session-v2:' + payload + ':' + adminPassword());
}

export function createAdminSessionToken() {
  const expires = Date.now() + SESSION_HOURS * 60 * 60 * 1000;
  const payload = String(expires);
  return `${payload}.${signSession(payload)}`;
}

export function verifyAdminSessionToken(token?: string | null) {
  if (!adminConfigured() || !token) return false;
  const [expiresRaw, signature, ...extra] = token.split('.');
  if (extra.length) return false;
  if (!expiresRaw || !signature) return false;
  const expires = Number(expiresRaw);
  const now = Date.now();
  if (!Number.isSafeInteger(expires) || expires <= now || expires > now + SESSION_HOURS * 60 * 60 * 1000) return false;
  return safeEqual(signature, signSession(expiresRaw));
}

// A trusted-device credential is separate from the short-lived admin session.
function signDevice(payload: string) {
  return sign('admin-device-v1:' + payload + ':' + adminPassword());
}

export function createAdminDeviceToken(now = Date.now()) {
  const payload = String(now + ADMIN_DEVICE_MAX_AGE * 1000) + '.' + crypto.randomBytes(32).toString('hex');
  return payload + '.' + signDevice(payload);
}

export function verifyAdminDeviceToken(token?: string | null, now = Date.now()) {
  if (!adminConfigured() || !token) return false;
  const [expiresRaw, nonce, signature, ...extra] = token.split('.');
  if (extra.length || !/^\d+$/.test(expiresRaw || '') || !/^[a-f0-9]{64}$/.test(nonce || '') || !/^[a-f0-9]{64}$/.test(signature || '')) return false;
  const expires = Number(expiresRaw);
  if (!Number.isSafeInteger(expires) || expires <= now || expires > now + ADMIN_DEVICE_MAX_AGE * 1000) return false;
  return safeEqual(signature, signDevice(expiresRaw + '.' + nonce));
}

export function verifyAdminQuickPin(pin: string, token?: string | null) {
  return pin === '0' && verifyAdminDeviceToken(token);
}

export function getAdminTokenFromRequest(req: Request, name = ADMIN_COOKIE) {
  const cookie = req.headers.get('cookie') || '';
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  try { return match ? decodeURIComponent(match[1]) : null; } catch { return null; }
}

export function isAdminRequest(req: Request) {
  return verifyAdminSessionToken(getAdminTokenFromRequest(req));
}

export const ADMIN_SESSION_MAX_AGE = SESSION_HOURS * 60 * 60;
