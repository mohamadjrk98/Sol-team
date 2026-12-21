'use client';
import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { ImagePlus, Loader2, LogOut, Plus, Save, ShieldCheck, UserRound, ExternalLink, ChevronDown } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { volunteerImageError } from '@/lib/volunteer-image';
import { LEVELS, TEAMS, slugify } from '@/lib/volunteer-entry';
import { normalizeTeamNames } from '@/lib/teams';

type Row = Record<string, any>;
type Form = {
  id: string; slug: string; full_name: string; role: string; hierarchy_level: string; original_level: string;
  team_names: string[]; volunteer_status: string; joined_date: string; joined_year: string; age: string; location: string;
  avatar_url: string; bio: string; motivation: string; skills: string; works: string; achievements: string; certificates: string;
  photo_public: boolean;
};
const empty = (): Form => ({
  id: '', slug: '', full_name: '', role: '', hierarchy_level: 'volunteer', original_level: 'volunteer', team_names: [], volunteer_status: 'active',
  joined_date: '', joined_year: '', age: '', location: '', avatar_url: '', bio: '', motivation: '',
  skills: '', works: '', achievements: '', certificates: '', photo_public: false
});
const lines = (a: unknown) => (Array.isArray(a) ? a.join('\n') : '');
const fromRow = (r: Row): Form => ({
  ...empty(), id: r.id, slug: r.slug, full_name: r.full_name || '', role: r.role || '', hierarchy_level: r.hierarchy_level || 'volunteer',
  original_level: r.hierarchy_level || 'volunteer',
  team_names: normalizeTeamNames(r.team_names?.length ? r.team_names : (r.team_name ? [r.team_name] : [])), volunteer_status: r.volunteer_status || 'active',
  joined_date: r.joined_date || '', joined_year: r.joined_year ? String(r.joined_year) : '',
  age: r.age ? String(r.age) : '', location: r.location || '', avatar_url: r.avatar_url || '', bio: r.bio || '', motivation: r.motivation || '',
  skills: lines(r.skills), works: lines(r.works), achievements: lines(r.achievements), certificates: lines(r.certificates),
  photo_public: Boolean(r.photo_public)
});
const optionalDetails = [
  { key: 'bio', label: 'نبذة شخصية', placeholder: 'نبذة مختصرة عن المتطوع' },
  { key: 'motivation', label: 'الدافع للتطوع', placeholder: 'لماذا تطوّع؟' },
  { key: 'skills', label: 'المهارات', placeholder: 'كل مهارة في سطر' },
  { key: 'works', label: 'الأعمال والمشاريع', placeholder: 'كل عمل في سطر' },
  { key: 'achievements', label: 'الإنجازات', placeholder: 'كل إنجاز في سطر' },
  { key: 'certificates', label: 'الشهادات', placeholder: 'كل شهادة في سطر' }
] as const;

async function squareImage(file: File, size = 640): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close();
  return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), file.type === 'image/png' || file.type === 'image/webp' ? 'image/png' : 'image/jpeg', 0.88));
}

export default function TeamEntry() {
  const [phase, setPhase] = useState<'loading' | 'unconfigured' | 'login' | 'ready'>('loading');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const [f, setF] = useState<Form>(empty());
  const [mode, setMode] = useState<'create' | 'edit'>('create');
  const [formVersion, setFormVersion] = useState(0);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string; slug?: string } | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadRows = useCallback(async () => {
    try {
    const res = await fetch('/api/team-entry/volunteers', { cache: 'no-store' });
    if (res.status === 401) { setPhase('login'); return; }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg({ type: 'err', text: json.error || 'تعذر تحميل القائمة.' }); return; }
    setRows(json.volunteers || []);
    } catch { setMsg({ type: 'err', text: 'تعذر الاتصال لتحميل القائمة. حاول تحديث الصفحة.' }); }
  }, []);

  useEffect(() => {
    fetch('/api/team-entry/session', { cache: 'no-store' }).then((r) => r.json()).then((j) => {
      if (!j.configured) return setPhase('unconfigured');
      if (j.authenticated) { setPhase('ready'); loadRows(); } else setPhase('login');
    }).catch(() => setPhase('login'));
  }, [loadRows]);

  async function login(e: FormEvent) {
    e.preventDefault(); setBusy(true); setLoginError('');
    try {
      const res = await fetch('/api/team-entry/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return setLoginError(json.error || 'تعذر تسجيل الدخول.');
      setPassword(''); setPhase('ready'); loadRows();
    } catch { setLoginError('تعذر الاتصال بالخادم. تحقق من الشبكة وأعد المحاولة.'); }
    finally { setBusy(false); }
  }
  async function logout() {
    try {
      const res = await fetch('/api/team-entry/session', { method: 'DELETE' });
      if (!res.ok) throw new Error('logout');
      setRows([]); setF(empty()); setMsg(null); setMode('create'); setFormVersion(v => v + 1); setQ(''); setPhase('login');
    } catch { setMsg({ type: 'err', text: 'تعذر تسجيل الخروج. تحقق من الاتصال وأعد المحاولة.' }); }
  }

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const text = (k: keyof Form) => ({ name: k, value: f[k] as string, onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never) });
  function startNew() { setF(empty()); setMode('create'); setFormVersion(v => v + 1); setMsg(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function startEdit(r: Row) { setF(fromRow(r)); setMode('edit'); setFormVersion(v => v + 1); setMsg(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }

  async function pickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    const issue = volunteerImageError(file);
    if (issue) { setMsg({ type: 'err', text: issue }); return; }
    setUploading(true); setMsg(null);
    try {
      let blob: Blob;
      try { blob = await squareImage(file); } catch { setMsg({ type: 'err', text: 'تعذر قراءة الصورة. جرّب ملف JPG أو PNG آخر.' }); return; }
      const fd = new FormData(); fd.append('file', new File([blob], blob.type === 'image/png' ? 'avatar.png' : 'avatar.jpg', { type: blob.type })); fd.append('slug', f.slug || slugify(f.full_name));
      const res = await fetch('/api/team-entry/upload', { method: 'POST', body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return setMsg({ type: 'err', text: json.error || (res.status === 413 ? 'حجم الصورة بعد التجهيز أكبر من الحد المتاح.' : 'تعذر رفع الصورة. أعد المحاولة.') });
      if (typeof json.url !== 'string' || !json.url) return setMsg({ type: 'err', text: 'لم يرجع التخزين رابط الصورة. أعد المحاولة.' });
      setF(p => ({ ...p, avatar_url: json.url, photo_public: true }));
      setMsg({ type: 'ok', text: 'تم رفع الصورة.' });
    } catch { setMsg({ type: 'err', text: 'تعذر الاتصال أثناء رفع الصورة. تحقق من الإنترنت وأعد المحاولة.' }); }
    finally { setUploading(false); }
  }

  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/team-entry/volunteers', { method: mode === 'create' ? 'POST' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        id: mode === 'edit' ? f.id : undefined, slug: f.slug, full_name: f.full_name, hierarchy_level: f.hierarchy_level, team_names: f.team_names,
        joined_date: f.joined_date, joined_year: f.joined_year, age: f.age, location: f.location,
        avatar_url: f.avatar_url, bio: f.bio, motivation: f.motivation,
        skills: f.skills.split(/\r?\n/), works: f.works.split(/\r?\n/),
        achievements: f.achievements.split(/\r?\n/), certificates: f.certificates.split(/\r?\n/)
      }) });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) { setPhase('login'); return; }
      if (!res.ok || !json.ok || !json.id) {
        setMsg({ type: 'err', text: json.error || 'تعذر الحفظ.' });
        if (json.field) {
          const el = document.getElementsByName(String(json.field))[0] as HTMLElement | undefined;
          const panel = el?.closest('details');
          if (panel) panel.open = true;
          el?.focus();
        }
        return;
      }
      setMsg({ type: 'ok', slug: json.published ? json.slug : undefined, text: json.published ? 'تم الحفظ والنشر بنجاح.' : 'تم الحفظ. العضو المفصول يبقى غير منشور.' });
      setMode('edit'); setF(p => ({ ...p, id: json.id, slug: json.slug, photo_public: Boolean(json.photo_public), role: p.original_level === p.hierarchy_level && p.role ? p.role : (LEVELS[p.hierarchy_level as keyof typeof LEVELS] || LEVELS.volunteer).label, original_level: p.hierarchy_level }));
      await loadRows();
    } catch { setMsg({ type: 'err', text: 'انقطع الاتصال أثناء الحفظ. بياناتك ما زالت في النموذج، حدّث القائمة للتحقق قبل إعادة الإرسال.' }); }
    finally { setBusy(false); }
  }

  const level = LEVELS[f.hierarchy_level as keyof typeof LEVELS] || LEVELS.volunteer;
  const shown = rows.filter((r) => !q || [r.full_name, r.role, r.team_name, r.slug].join(' ').includes(q));

  if (phase === 'loading') return <main className="entry-shell"><p className="muted" role="status">جارٍ التحميل…</p></main>;
  if (phase === 'unconfigured') return <main className="entry-shell"><section className="card entry-login"><h1>الدخول غير مُفعّل</h1><p className="muted">لم يُضبط المتغيران <code>ENTRY_PASSWORD</code> و<code>ENTRY_SESSION_SECRET</code> في إعدادات الخادم، لذلك لا يمكن لأحد الدخول. اضبطهما ثم أعد تشغيل الموقع.</p></section></main>;
  if (phase === 'login') return <main className="entry-shell"><form className="card entry-login admin-form" onSubmit={login}>
    <img src="/logo.png" alt="شعار أبناء الأرض" width={72} height={72} style={{ margin: '0 auto' }} />
    <h1>إضافة المتطوعين</h1><p className="muted">هذه الصفحة للإدارة فقط. أدخل كلمة السر للمتابعة.</p>
    {loginError && <p className="error" role="alert">{loginError}</p>}
    <label className="label">كلمة السر<input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus required /></label>
    <button className="btn" type="submit" disabled={busy}>{busy ? <Loader2 size={18} className="spin" /> : <ShieldCheck size={18} />} دخول</button>
  </form></main>;

  const preview = { name: f.full_name || 'اسم المتطوع', role: f.original_level === f.hierarchy_level && f.role ? f.role : level.label };
  return <main className="entry-shell">
    <header className="entry-top card">
      <div className="entry-brand"><img src="/logo.png" alt="" width={44} height={44} /><div><strong>نموذج إضافة المتطوعين</strong></div></div>
      <div className="entry-top-actions"><ThemeToggle /><button type="button" className="btn secondary" onClick={logout} disabled={busy || uploading}><LogOut size={17} /> خروج</button></div>
    </header>

    <div className="entry-layout">
      <aside className="card entry-list" aria-label="المتطوعون الحاليون">
        <button type="button" className="btn" onClick={startNew} disabled={busy || uploading}><Plus size={18} /> متطوع جديد</button>
        <input className="input" placeholder="ابحث للتعديل…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث في المتطوعين" />
        <ul className="entry-items">{shown.map((r) => <li key={r.slug}><button type="button" className={`entry-item ${mode === 'edit' && f.slug === r.slug ? 'active' : ''}`} onClick={() => startEdit(r)} disabled={busy || uploading}>
          <strong>{r.full_name}</strong><small>{r.role || 'متطوع'} · {r.is_published ? 'منشور' : 'غير منشور'}</small></button></li>)}
          {shown.length === 0 && <li className="muted">لا نتائج.</li>}</ul>
      </aside>

      <form className="card admin-form entry-form" onSubmit={save} noValidate>
        <h2>{mode === 'create' ? 'إضافة متطوع جديد' : `تعديل: ${f.full_name}`}</h2>
        <div aria-live="polite">{msg && <p className={msg.type === 'ok' ? 'success' : 'error'} role={msg.type === 'ok' ? 'status' : 'alert'}>{msg.text} {msg.slug && <a href={`/volunteers/${msg.slug}`} target="_blank" rel="noreferrer">عرض الصفحة <ExternalLink size={14} /></a>}</p>}</div>

        <fieldset className="entry-group"><legend>البيانات الأساسية</legend><div className="form-grid">
          <label className="label">الاسم الكامل *<input className="input" {...text('full_name')} required /></label>
          <label className="label">المستوى التنظيمي<select className="input" {...text('hierarchy_level')}>{Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <div className="label wide">الفرق<div>{TEAMS.map(t => <label className="featured-check" key={t}><input type="checkbox" checked={f.team_names.includes(t)} onChange={e => setF(p => { const teams = e.target.checked ? [...p.team_names,t] : p.team_names.filter(x=>x!==t); return {...p,team_names:teams}; })}/>{t}</label>)}</div></div>
        </div></fieldset>

        <fieldset className="entry-group"><legend>الانضمام والتعريف</legend><div className="form-grid">
          <label className="label">تاريخ الانضمام<input className="input" type="date" {...text('joined_date')} /></label>
          {!f.joined_date && <label className="label">سنة الانضمام (إن لم يُعرف التاريخ)<input className="input" {...text('joined_year')} inputMode="numeric" placeholder="2025" /></label>}
          <label className="label">العمر (اختياري، خاص)<input className="input" {...text('age')} inputMode="numeric" placeholder="12 – 80" /></label>
          <label className="label wide">الموقع (عام)<input className="input" {...text('location')} placeholder="مثال: مصياف - سوريا" /></label>
        </div></fieldset>

        <fieldset className="entry-group"><legend>الصورة الشخصية</legend>
          <div className="entry-photo">
            {f.avatar_url ? <img src={f.avatar_url} alt="معاينة الصورة" width={96} height={96} /> : <span className="entry-photo-empty"><UserRound size={40} /></span>}
            <div><label className="btn secondary entry-file"><ImagePlus size={17} /> {uploading ? 'جارٍ الرفع…' : 'اختيار صورة'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={pickPhoto} disabled={uploading || busy} hidden /></label><small style={{display:'block',marginTop:6}}>JPG / PNG / WEBP — حتى 5MB</small>
              {f.avatar_url && <button type="button" className="btn secondary" onClick={() => setF(p => ({ ...p, avatar_url: '', photo_public: false }))}>إزالة</button>}
              <p className="muted">تُقصّ تلقائياً بشكل مربع.</p></div>
          </div></fieldset>

        <fieldset className="entry-group"><legend>تفاصيل إضافية (اختيارية)</legend>
          <div className="entry-detail-grid" key={formVersion}>
            {optionalDetails.map(({ key, label, placeholder }) => <details className="entry-detail" key={key}>
              <summary><span>{label}</span><span className="entry-detail-action"><span className="entry-more">عرض المزيد</span><span className="entry-less">إخفاء</span><ChevronDown size={16} /></span></summary>
              <textarea className="textarea" aria-label={label} placeholder={placeholder} {...text(key)} rows={3} />
            </details>)}
          </div>
        </fieldset>

        <div className="entry-preview card" aria-label="معاينة البطاقة">
          <span className="muted">معاينة البطاقة</span>
          {f.avatar_url && f.photo_public ? <img src={f.avatar_url} alt="" width={72} height={72} className="entry-prev-img" /> : <span className="entry-photo-empty"><UserRound size={32} /></span>}
          <h3>{preview.name}</h3><p className="muted">{preview.role}</p>
          <div className="pill-row"><span className="pill yellow">{level.department}</span>{f.team_names.map(t=><span key={t} className="pill">{t}</span>)}</div>
          <p className="muted">{f.bio.slice(0, 95)}</p>
        </div>

        <button className="btn" type="submit" disabled={busy || uploading}>{busy ? <Loader2 size={18} className="spin" /> : <Save size={18} />} {f.volunteer_status === 'dismissed' ? 'حفظ التعديلات' : 'حفظ ونشر'}</button>
      </form>
    </div>
  </main>;
}
