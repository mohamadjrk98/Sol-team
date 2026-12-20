import { createHash, randomUUID } from 'node:crypto';

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'
};

/** Storage keys must be safe ASCII; public profile slugs may be Unicode. */
export function photoStorageFolder(slug: unknown): string {
  const value = typeof slug === 'string' ? slug.trim().normalize('NFC').toLowerCase() : '';
  if (!value) return 'volunteer';
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 80) return value;
  return 'volunteer-' + createHash('sha256').update(value).digest('hex').slice(0, 24);
}

/** Generate the extension from the validated MIME type, never a client filename. */
export function photoStoragePath(slug: unknown, mime: string): string {
  const ext = Object.prototype.hasOwnProperty.call(MIME_EXTENSIONS, mime) ? MIME_EXTENSIONS[mime] : null;
  if (!ext) throw new Error('Unsupported image type');
  return `${photoStorageFolder(slug)}/${Date.now()}-${randomUUID()}.${ext}`;
}

export function imageSignatureMatches(mime: string, bytes: Buffer): boolean {
  return ((mime === 'image/jpeg' || mime === 'image/jpg') && bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    || (mime === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    || (mime === 'image/webp' && bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP');
}

/** Return a useful, non-sensitive explanation without leaking storage paths. */
export function photoUploadFailure(error: unknown) {
  const e = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const status = String(e.statusCode ?? e.status ?? '');
  const message = typeof e.message === 'string' ? e.message : '';
  if (status === '413' || /maximum allowed size|payload too large|file size limit/i.test(message)) {
    return { error: 'حجم الصورة بعد التجهيز أكبر من الحد المتاح للتخزين. جرّب صورة أصغر.', status: 413 };
  }
  if (status === '401' || status === '403') {
    return { error: 'تعذر الوصول إلى تخزين الصور. تواصل مع الإدارة.', status: 503 };
  }
  return { error: 'تعذر حفظ الصورة في التخزين. أعد المحاولة بعد قليل.', status: 502 };
}
