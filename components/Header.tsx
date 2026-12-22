'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { Menu, X, ShieldCheck } from 'lucide-react';
import ThemeToggle from './ThemeToggle';

export default function Header({ shortName = 'أبناء الأرض' }: { shortName?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const taps = useRef<number[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [trustedDevice, setTrustedDevice] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);

  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);
  useEffect(() => {
    if (!adminOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAdminOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [adminOpen]);

  function handleLogoTap() {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 4500), now];
    if (taps.current.length >= 3) {
      taps.current = [];
      setPassword('');
      setError('');
      setAdminOpen(true);
      setRememberDevice(false);
      setTrustedDevice(false);
      fetch('/api/admin/session', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => setTrustedDevice(j?.trustedDevice === true)).catch(() => {});
    }
  }

  async function adminLogin(e: FormEvent) {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, rememberDevice })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return setError(json.error || 'تعذر تسجيل الدخول.');
      setAdminOpen(false);
      router.push('/admin/dashboard');
      router.refresh();
    } catch {
      setError('تعذر الاتصال. حاول مجدداً.');
    } finally { setLoading(false); }
  }

  async function forgetDevice() {
    try {
      const res = await fetch('/api/admin/session?forget_device=1', { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setTrustedDevice(false);
      setRememberDevice(false);
      setPassword('');
      setError('');
    } catch { setError('تعذر إلغاء تذكّر الجهاز. حاول مجدداً.'); }
  }

  const links = [
    ['/', 'الرئيسية'], ['/volunteers', 'المتطوعون'], ['/organization', 'الهيكل التنظيمي'], ['/blog', 'الأعمال والمدونة'],
    ['/events', 'الفعاليات'], ['/quran', 'القرآن الكريم'], ['/daily-question', 'سؤال اليوم'], ['/gratitude', 'جدار الامتنان'], ['/weather', 'طقس حماة'], ['/announcements', 'إعلانات الفريق'], ['/impact', 'الإحصائيات']
  ];

  return <>
    {pathname === "/" && <a className="sol-v8-skip-link" href="#main-content">تجاوز القائمة إلى المحتوى</a>}
    <header className="nav">
      <div className="container nav-inner">
        <div className="brand">
          <button type="button" className="hidden-admin-trigger" onClick={handleLogoTap} aria-label="شعار الفريق">
            <span className="logo-wrap"><Image src="/logo.png" alt="شعار الفريق" width={54} height={54} priority /></span>
          </button>
          <Link href="/">{shortName}</Link>
        </div>

        <nav id="sol-main-navigation" className={`links ${menuOpen ? 'open' : ''}`} aria-label="التنقل الرئيسي">
          {links.map(([href, label]) => <Link key={href} className={pathname === href ? 'active' : ''} aria-current={pathname === href ? 'page' : undefined} href={href}>{label}</Link>)}
        </nav>

        <div className="nav-actions">
          <ThemeToggle />
          <button className="mobile-menu-btn" type="button" onClick={() => setMenuOpen(v => !v)} aria-label={menuOpen ? 'إغلاق القائمة' : 'فتح القائمة'} aria-expanded={menuOpen} aria-controls="sol-main-navigation">
            {menuOpen ? <X size={22}/> : <Menu size={22}/>} 
          </button>
        </div>
      </div>
    </header>

    {adminOpen && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.currentTarget === e.target) setAdminOpen(false); }}>
      <section className="admin-secret-modal" role="dialog" aria-modal="true" aria-labelledby="admin-login-title">
        <button className="modal-close" type="button" onClick={() => setAdminOpen(false)} aria-label="إغلاق"><X size={20}/></button>
        <div className="admin-secret-icon"><ShieldCheck size={28}/></div>
        <h2 id="admin-login-title">دخول الإدارة</h2>
        <p>{trustedDevice ? 'أدخل رمز الدخول السريع أو كلمة مرور الإدارة.' : 'أدخل كلمة مرور الإدارة لتسجيل الدخول.'}</p>
        <form onSubmit={adminLogin}>
          <label className="label">{trustedDevice ? 'رمز الدخول السريع' : 'كلمة المرور'}
            <input autoFocus className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          {!trustedDevice && <label style={{display:'flex',alignItems:'center',gap:8,margin:'12px 0'}}>
            <input type="checkbox" checked={rememberDevice} onChange={e => setRememberDevice(e.target.checked)} />
            تذكّر هذا الجهاز الخاص لمدة 7 أيام
          </label>}
          {error && <p className="error compact">{error}</p>}
          <button className="btn admin-login-submit" disabled={loading}>{loading ? 'جارٍ التحقق...' : 'دخول لوحة الإدارة'}</button>
        </form>
        {trustedDevice && <button type="button" className="btn secondary" style={{marginTop:12}} onClick={forgetDevice}>إلغاء تذكّر الجهاز</button>}
      </section>
    </div>}
  </>;
}
