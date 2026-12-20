// Original volunteer images may be up to 5 MiB. Compress larger uploads in
// the browser to fit Vercel's 4.5 MB total HTTP request-body limit.
export const MAX_VOLUNTEER_IMAGE_BYTES = 5 * 1024 * 1024;
export const SAFE_IMAGE_UPLOAD_BYTES = 4 * 1024 * 1024;
export const VOLUNTEER_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function volunteerImageError(file: { size: number; type: string }) {
  if (!VOLUNTEER_IMAGE_TYPES.includes(file.type)) return 'نوع الصورة غير مدعوم. استخدم JPG أو PNG أو WEBP.';
  if (file.size > MAX_VOLUNTEER_IMAGE_BYTES) return 'حجم الصورة يجب ألا يتجاوز 5MB.';
  if (file.size === 0) return 'الصورة فارغة.';
  return null;
}
