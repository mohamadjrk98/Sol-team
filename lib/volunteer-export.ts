import { Zip, ZipPassThrough, strToU8 } from 'fflate';

export type ExportVolunteer = { id: string; full_name: string; avatar_url: string | null };
type Photo = { bytes: Uint8Array; extension: string };
type Entry = { name: string; filename: string; status: string };

export function exportFilename(name: string): string {
  const cleaned = name.normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/gu, ' ').replace(/^[. ]+|[. ]+$/g, '');
  const bounded = Array.from(cleaned).slice(0, 100).join('').replace(/[. ]+$/g, '') || 'متطوع';
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(bounded) ? '_' + bounded : bounded;
}

/** Only read profile objects in our own configured Storage bucket; never fetch an arbitrary URL. */
export function volunteerPhotoPath(url: string, baseUrl: string): string | null {
  try {
    const photo = new URL(url);
    if (photo.origin !== new URL(baseUrl).origin || photo.username || photo.password) return null;
    const prefix = '/storage/v1/object/public/volunteer-photos/';
    if (!photo.pathname.startsWith(prefix)) return null;
    const key = decodeURIComponent(photo.pathname.slice(prefix.length));
    if (!key || key.split('/').some(s => !s || s === '.' || s === '..') || /[\\\x00-\x1f]/.test(key)) return null;
    return key;
  } catch { return null; }
}

export function imageExtension(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg';
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)) return 'png';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0,4))==='RIFF' && String.fromCharCode(...bytes.subarray(8,12))==='WEBP') return 'webp';
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(String.fromCharCode(...bytes.subarray(0,6)))) return 'gif';
  return null;
}

function uniquePhotoName(name: string, extension: string, used: Set<string>) {
  const stem = exportFilename(name);
  let i = 1, filename = stem + '.' + extension;
  while (used.has(filename.toLowerCase())) filename = stem + ' (' + (++i) + ').' + extension;
  used.add(filename.toLowerCase());
  return 'photos/' + filename;
}

function csvCell(value: string) {
  // Stop spreadsheet programs interpreting an untrusted name as a formula.
  const safe = /^[\s]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

/** Stored ZIP rather than recompressing photos. The stream is paced by the download consumer. */
export function volunteerArchive(
  rows: readonly ExportVolunteer[],
  getPhoto: (url: string) => Promise<Photo | null>,
  generatedAt = new Date().toISOString()
): ReadableStream<Uint8Array> {
  let stopped = false;
  async function* generate(): AsyncGenerator<Uint8Array> {
    const chunks: Uint8Array[] = [];
    let zipError: Error | null = null;
    const zip = new Zip((error, data) => {
      if (error) zipError = error;
      if (data?.length) chunks.push(data);
    });
    const entries: Entry[] = [];
    const used = new Set<string>();
    const add = (filename: string, bytes: Uint8Array) => {
      const file = new ZipPassThrough(filename);
      zip.add(file); file.push(bytes, true);
      if (zipError) throw zipError;
    };
    // Bound the simultaneous image reads; preserve a stable filename order.
    for (let offset=0; offset<rows.length && !stopped; offset+=6) {
      const batch = rows.slice(offset,offset+6);
      const photos = await Promise.all(batch.map(async row => {
        if (!row.avatar_url) return null;
        try { return await getPhoto(row.avatar_url); } catch { return null; }
      }));
      if (stopped) return;
      for (let i=0;i<batch.length;i++) {
        const row=batch[i], photo=photos[i];
        if (photo) {
          const filename=uniquePhotoName(row.full_name,photo.extension,used);
          add(filename,photo.bytes);
          entries.push({name:row.full_name,filename,status:'تم تصدير الصورة'});
          yield* chunks.splice(0);
        } else {
          entries.push({name:row.full_name,filename:'',status:row.avatar_url?'تعذر تنزيل الصورة':'لا توجد صورة'});
        }
      }
    }
    if (stopped) return;
    const csv = '\ufeff' + [
      ['اسم المتطوع','اسم ملف الصورة','حالة الصورة'].map(csvCell).join(','),
      ...entries.map(e=>[e.name,e.filename,e.status].map(csvCell).join(','))
    ].join('\r\n')+'\r\n';
    add('volunteers.csv',strToU8(csv));
    const copied=entries.filter(x=>x.filename).length;
    const without=entries.filter(x=>x.status==='لا توجد صورة').length;
    const failed=entries.length-copied-without;
    add('README.txt',strToU8([
      'فريق أبناء الأرض — تصدير أسماء وصور المتطوعين',
      'وقت إنشاء النسخة (UTC): '+generatedAt,
      'عدد الأسماء: '+entries.length,
      'عدد الصور المصدّرة: '+copied,
      'الأعضاء دون صورة: '+without,
      'صور تعذر تنزيلها: '+failed,
      'يحتوي volunteers.csv على جميع الأسماء وملف الصورة وحالته.',
      'تتضمن هذه الحزمة بيانات شخصية. احفظها في مكان آمن ولا تنشرها دون موافقة أصحابها.'
    ].join('\r\n')));
    zip.end();
    if (zipError) throw zipError;
    yield* chunks.splice(0);
  }
  const generator=generate();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next=await generator.next();
        if (stopped) return;
        if (next.done) controller.close();
        else controller.enqueue(next.value);
      } catch (error) { if (!stopped) controller.error(error); }
    },
    async cancel() { stopped=true; await generator.return(undefined); }
  });
}
