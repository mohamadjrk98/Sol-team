'use client';
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ImagePlus, Loader2, LogOut, Plus, Save, ShieldCheck, UserRound, ExternalLink } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { LEVELS, STATUSES, TEAMS, placementHints, slugify } from '@/lib/volunteer-entry';

type Row = Record<string, any>;
type Form = {
  slug: string; full_name: string; role: string; hierarchy_level: string; team_name: string; team_names: string[]; volunteer_status: string;
  position_rank: string; specialization: string; joined_date: string; joined_year: string; age: string; location: string;
  avatar_url: string; bio: string; motivation: string; skills: string; works: string; achievements: string; certificates: string;
  exit_reason: string; is_featured: boolean;
  legacy_public: boolean; consent_confirmed: boolean; consent_recorded_at: string; consent_note: string;
  is_published: boolean; photo_public: boolean; show_age: boolean; show_location: boolean; card_enabled: boolean;
};
const empty = (): Form => ({
  slug: '', full_name: '', role: '', hierarchy_level: 'volunteer', team_name: '', team_names: [], volunteer_status: 'active', position_rank: '',
  specialization: '', joined_date: '', joined_year: '', age: '', location: '', avatar_url: '', bio: '', motivation: '',
  skills: '', works: '', achievements: '', certificates: '', exit_reason: '', is_featured: false,
  legacy_public: false, consent_confirmed: false, consent_recorded_at: '', consent_note: '',
  is_published: false, photo_public: false, show_age: false, show_location: false, card_enabled: false
});
const lines = (a: unknown) => (Array.isArray(a) ? a.join('\n') : '');
const fromRow = (r: Row): Form => ({
  ...empty(), slug: r.slug, full_name: r.full_name || '', role: r.role || '', hierarchy_level: r.hierarchy_level || 'volunteer',
  team_name: r.team_name || '', team_names: r.team_names?.length ? r.team_names : (r.team_name ? [r.team_name] : []), volunteer_status: r.volunteer_status || 'active', position_rank: r.position_rank ? String(r.position_rank) : '',
  specialization: r.specialization || '', joined_date: r.joined_date || '', joined_year: r.joined_year ? String(r.joined_year) : '',
  age: r.age ? String(r.age) : '', location: r.location || '', avatar_url: r.avatar_url || '', bio: r.bio || '', motivation: r.motivation || '',
  skills: lines(r.skills), works: lines(r.works), achievements: lines(r.achievements), certificates: lines(r.certificates),
  exit_reason: r.exit_reason || '', is_featured: Boolean(r.is_featured),
  legacy_public: Boolean(r.legacy_public), consent_confirmed: Boolean(r.consent_recorded_at), consent_recorded_at: r.consent_recorded_at || '', consent_note: r.consent_note || '',
  is_published: Boolean(r.is_published), photo_public: Boolean(r.photo_public), show_age: Boolean(r.show_age),
  show_location: Boolean(r.show_location), card_enabled: Boolean(r.card_enabled)
});

async function squareJpeg(file: File, size = 640): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close();
  return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/jpeg', 0.88));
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
  const [slugTouched, setSlugTouched] = useState(false);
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
      setRows([]); setF(empty()); setMsg(null); setMode('create'); setSlugTouched(false); setQ(''); setPhase('login');
    } catch { setMsg({ type: 'err', text: 'تعذر تسجيل الخروج. تحقق من الاتصال وأعد المحاولة.' }); }
  }

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const text = (k: keyof Form) => ({ name: k, value: f[k] as string, onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never) });
  const check = (k: keyof Form) => ({ name: k, checked: f[k] as boolean, onChange: (e: ChangeEvent<HTMLInputElement>) => set(k, e.target.checked as never) });

  function onName(e: ChangeEvent<HTMLInputElement>) {
    const v = e.target.value;
    setF((p) => ({ ...p, full_name: v, slug: mode === 'create' && !slugTouched ? slugify(v) : p.slug }));
  }
  function startNew() { setF(empty()); setMode('create'); setSlugTouched(false); setMsg(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function startEdit(r: Row) { setF(fromRow(r)); setMode('edit'); setMsg(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }

  async function pickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setUploading(true); setMsg(null);
    try {
      const blob = await squareJpeg(file);
      const fd = new FormData(); fd.append('file', new File([blob], 'avatar.jpg', { type: 'image/jpeg' })); fd.append('slug', f.slug || slugify(f.full_name));
      const res = await fetch('/api/team-entry/upload', { method: 'POST', body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return setMsg({ type: 'err', text: json.error || 'تعذر رفع الصورة.' });
      set('avatar_url', json.url);
      setMsg({ type: 'ok', text: 'رُفعت الصورة (قُصّت تلقائياً من الوسط كمربع). اضغط «حفظ» لتثبيتها.' });
    } catch { setMsg({ type: 'err', text: 'تعذر قراءة الصورة. جرّب ملف JPG أو PNG آخر.' }); }
    finally { setUploading(false); }
  }

  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/team-entry/volunteers', { method: mode === 'create' ? 'POST' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) { setPhase('login'); return; }
      if (!res.ok) {
        setMsg({ type: 'err', text: json.error || 'تعذر الحفظ.' });
        if (json.field) (document.querySelector(`[name="${json.field}"]`) as HTMLElement | null)?.focus();
        return;
      }
      setMsg({ type: 'ok', slug: json.slug, text: 'تم الحفظ.' + (json.warnings?.length ? ' ' + json.warnings.join(' ') : '') });
      setMode('edit'); setF((p) => ({ ...p, slug: json.slug, legacy_public: false, consent_recorded_at: json.consent_recorded_at || '' }));
      await loadRows();
    } catch { setMsg({ type: 'err', text: 'انقطع الاتصال أثناء الحفظ. بياناتك ما زالت في النموذج، أعد المحاولة.' }); }
    finally { setBusy(false); }
  }

  const level = LEVELS[f.hierarchy_level as keyof typeof LEVELS] || LEVELS.volunteer;
  const hints = useMemo(() => placementHints({ ...f, position_rank: Number(f.position_rank) || level.defaultRank }), [f, level.defaultRank]);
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

  const preview = { name: f.full_name || 'اسم المتطوع', role: f.role || level.label };
  return <main className="entry-shell">
    <header className="entry-top card">
      <div className="entry-brand"><img src="/logo.png" alt="" width={44} height={44} /><div><strong>نموذج إضافة المتطوعين</strong><small className="muted">ما تحفظه هنا يظهر في الموقع حسب إعدادات النشر</small></div></div>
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
        <div aria-live="polite">{msg && <p className={msg.type === 'ok' ? 'success' : 'error'} role={msg.type === 'ok' ? 'status' : 'alert'}>{msg.text} {msg.slug && f.is_published && <a href={`/volunteers/${msg.slug}`} target="_blank" rel="noreferrer">عرض الصفحة <ExternalLink size={14} /></a>}</p>}</div>

        <fieldset className="entry-group"><legend>البيانات الأساسية</legend><div className="form-grid">
          <label className="label">الاسم الكامل *<input className="input" name="full_name" value={f.full_name} onChange={onName} required /></label>
          <label className="label">معرّف الصفحة (slug) *<input className="input" name="slug" value={f.slug} onChange={(e) => { setSlugTouched(true); set('slug', slugify(e.target.value)); }} readOnly={mode === 'edit'} dir="ltr" /><small className="muted">{mode === 'edit' ? 'لا يتغير بعد الإنشاء لأن الروابط ورمز QR تعتمد عليه.' : 'يُقترح من الاسم، ويصبح رابط الصفحة.'}</small></label>
          <label className="label">المنصب / المهمة<input className="input" {...text('role')} placeholder="رئيس مجلس إدارة / منسق / متطوع" /></label>
          <label className="label">المستوى التنظيمي<select className="input" {...text('hierarchy_level')}>{Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select><small className="muted">القسم: {level.department} (يُحدَّد تلقائياً)</small></label>
          <div className="label">الفرق (يمكن اختيار أكثر من فريق)<div>{TEAMS.filter((t,i)=>i<4||f.team_names.includes(t)).map(t => <label className="featured-check" key={t}><input type="checkbox" checked={f.team_names.includes(t)} onChange={e => setF(p => { const teams = e.target.checked ? [...p.team_names,t] : p.team_names.filter(x=>x!==t); return {...p,team_names:teams,team_name:teams[0]||''}; })}/>{t}</label>)}</div></div>
          <label className="label">الحالة<select className="input" {...text('volunteer_status')}>{Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="label">ترتيب الظهور<input className="input" {...text('position_rank')} inputMode="numeric" placeholder={String(level.defaultRank)} /><small className="muted">الأصغر يظهر أولاً. الافتراضي لهذا المستوى: {level.defaultRank}.</small></label>
          <label className="label">التخصص<input className="input" {...text('specialization')} /></label>
        </div></fieldset>

        <fieldset className="entry-group"><legend>الانضمام والتعريف</legend><div className="form-grid">
          <label className="label">تاريخ الانضمام<input className="input" type="date" {...text('joined_date')} /></label>
          {!f.joined_date && <label className="label">سنة الانضمام (إن لم يُعرف التاريخ)<input className="input" {...text('joined_year')} inputMode="numeric" placeholder="2025" /></label>}
          <label className="label">العمر (اختياري)<input className="input" {...text('age')} inputMode="numeric" placeholder="12 – 80" /></label>
          <label className="label wide">الموقع<input className="input" {...text('location')} placeholder="مثال: مصياف - سوريا" /></label>
        </div></fieldset>

        <fieldset className="entry-group"><legend>الصورة الشخصية</legend>
          <div className="entry-photo">
            {f.avatar_url ? <img src={f.avatar_url} alt="معاينة الصورة" width={96} height={96} /> : <span className="entry-photo-empty"><UserRound size={40} /></span>}
            <div><label className="btn secondary entry-file"><ImagePlus size={17} /> {uploading ? 'جارٍ الرفع…' : 'اختيار صورة'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={pickPhoto} disabled={uploading || busy} hidden /></label>
              {f.avatar_url && <button type="button" className="btn secondary" onClick={() => set('avatar_url', '')}>إزالة</button>}
              <p className="muted">JPG / PNG / WEBP حتى 2MB. تُقصّ تلقائياً مربعة من الوسط. لن تظهر للزوار إلا إذا فعّلت «إظهار الصورة» أدناه.</p></div>
          </div></fieldset>

        <fieldset className="entry-group"><legend>النبذة والدافع</legend><div className="form-grid">
          <label className="label wide">نبذة شخصية<textarea className="textarea" {...text('bio')} /></label>
          <label className="label wide">لماذا تطوّع؟<textarea className="textarea" {...text('motivation')} /></label>
        </div></fieldset>

        <fieldset className="entry-group"><legend>المهارات والأعمال والإنجازات والشهادات <small className="muted">(كل سطر بند)</small></legend><div className="form-grid">
          <label className="label">المهارات<textarea className="textarea" {...text('skills')} /></label>
          <label className="label">الأعمال والمشاريع<textarea className="textarea" {...text('works')} /></label>
          <label className="label">الإنجازات<textarea className="textarea" {...text('achievements')} /></label>
          <label className="label">الشهادات<textarea className="textarea" {...text('certificates')} /></label>
        </div></fieldset>

        <fieldset className="entry-group"><legend>ملاحظات داخلية <small className="muted">(لا تظهر في الموقع أبداً)</small></legend>
          <label className="label">ملاحظات الحالة أو سبب المغادرة<textarea className="textarea" {...text('exit_reason')} /></label></fieldset>

        <fieldset className="entry-group entry-publish"><legend>النشر في الموقع</legend>
          {f.legacy_public && <p className="muted">هذا العضو منشور من قبل التحديث. لم تُسجّل موافقته تلقائياً. عند التعديل وثّق موافقته أو أوقف النشر.</p>}
          <label className="featured-check"><input type="checkbox" {...check('consent_confirmed')} /> وثّقتُ موافقة المتطوع على النشر{f.consent_recorded_at ? ` (${f.consent_recorded_at.slice(0, 10)})` : ''}</label>
          <label className="label">كيف ومتى وُثّقت الموافقة (داخلي)<input className="input" {...text('consent_note')} placeholder="مثال: موافقة شفهية في الاجتماع العام" /></label>
          <label className="featured-check"><input type="checkbox" {...check('is_published')} /> نشر صفحة المتطوع في «فريقنا»</label>
          <label className="featured-check"><input type="checkbox" {...check('is_featured')} /> إبرازه في الصفحة الرئيسية</label>
          <label className="featured-check"><input type="checkbox" {...check('photo_public')} /> إظهار الصورة</label>
          <label className="featured-check"><input type="checkbox" {...check('show_age')} /> إظهار العمر</label>
          <label className="featured-check"><input type="checkbox" {...check('show_location')} /> إظهار الموقع</label>
          <label className="featured-check"><input type="checkbox" {...check('card_enabled')} /> تفعيل بطاقة العضوية</label>
          <div className="entry-hints" aria-live="polite"><strong>أين سيظهر؟</strong><ul>{hints.map((h) => <li key={h}>{h}</li>)}</ul></div>
        </fieldset>

        <div className="entry-preview card" aria-label="معاينة البطاقة">
          <span className="muted">معاينة تقريبية للبطاقة</span>
          {f.avatar_url && f.photo_public ? <img src={f.avatar_url} alt="" width={72} height={72} className="entry-prev-img" /> : <span className="entry-photo-empty"><UserRound size={32} /></span>}
          <h3>{preview.name}</h3><p className="muted">{preview.role}</p>
          <div className="pill-row"><span className="pill yellow">{level.department}</span>{f.team_names.map(t=><span key={t} className="pill">{t}</span>)}</div>
          <p className="muted">{f.bio.slice(0, 95) || 'صفحة تعريفية للمتطوع وأعماله وإنجازاته.'}</p>
        </div>

        <button className="btn" type="submit" disabled={busy || uploading}>{busy ? <Loader2 size={18} className="spin" /> : <Save size={18} />} {mode === 'create' ? 'إضافة المتطوع' : 'حفظ التعديلات'}</button>
      </form>
    </div>
  </main>;
}
