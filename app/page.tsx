import GratitudeWall from '@/components/GratitudeWall';
import DonationSupport from '@/components/DonationSupport';
import DailyQuestion from '@/components/DailyQuestion';
import SolAnimatedStats from '@/components/SolAnimatedStats';
import HamaWeather from '@/components/HamaWeather';
import SolFieldGallery from '@/components/SolFieldGallery';
import Image from 'next/image';
import HomeBannerCarousel from '@/components/HomeBannerCarousel';
import { DEFAULT_HOME_HERO_IMAGE, getHomeBanners, getHomeHeroImage } from '@/lib/banners';
import Link from 'next/link';
import { ArrowLeft, BarChart3, HeartHandshake, Leaf, Network, Newspaper, Sparkles, Users } from 'lucide-react';
import VolunteerCard from '@/components/VolunteerCard';
import { getFeaturedVolunteers, getImpactMetrics, getInitiatives, getSiteSettings, getVolunteers } from '@/lib/supabase';
import { fieldTeams, teamDepartments } from '@/lib/sample-data';

// Refresh published homepage banners and content on each request.
export const dynamic = 'force-dynamic';

export default async function HomePage(){
 const [settings,volunteers,featured,initiatives,metrics,banners,heroImage]=await Promise.all([getSiteSettings(),getVolunteers(),getFeaturedVolunteers(),getInitiatives(),getImpactMetrics(),getHomeBanners(),getHomeHeroImage()]);
 const homepageVolunteers=featured.length>0?featured:volunteers.slice(0,6);
 const latest=initiatives.slice(0,3);const active=volunteers.filter(v=>(v.volunteer_status||'active')==='active').length;const teams=fieldTeams.length;const completed=initiatives.filter(i=>i.status==='completed').length;const hours=metrics.find(m=>m.label.includes('ساعات'));
 return <main id="main-content" className="sol-v8-main">
  <section className="hero home-hero"><div className="container hero-grid"><div className="hero-copy"><span className="eyebrow"><Sparkles size={15}/> تأسس بتاريخ {settings.founded_at}</span><h1>{settings.team_name}</h1><p className="slogan">{settings.slogan}</p><p className="lead">{settings.description}</p><div className="hero-actions">
<Link className="btn yellow" href="/join">انضم إلى الفريق <ArrowLeft size={18}/></Link>
<Link className="btn secondary" href="/blog">استكشف أعمالنا</Link>
</div></div><div className={`team-photo premium-photo${heroImage === DEFAULT_HOME_HERO_IMAGE ? " full-group-photo" : ""}`}><Image src={heroImage} alt={`صورة ${settings.team_name}`} width={heroImage === DEFAULT_HOME_HERO_IMAGE ? 1536 : 760} height={heroImage === DEFAULT_HOME_HERO_IMAGE ? 865 : 520} priority unoptimized={heroImage.startsWith("https://") || heroImage === DEFAULT_HOME_HERO_IMAGE}/><div className="photo-caption"><strong>{settings.slogan}</strong><span>{settings.location}</span></div></div></div></section>

  <HomeBannerCarousel items={banners}/>
  <section id="home-volunteers" className="section" aria-labelledby="home-volunteers-heading"><div className="container"><div className="section-head"><div><span className="section-kicker">وجوه تصنع الأثر</span><h2 id="home-volunteers-heading">المتطوعون</h2></div><div className="pill-row"><Link className="btn yellow" href="/volunteers"><Users size={18}/> عرض جميع المتطوعين</Link><Link className="btn secondary" href="/organization"><Network size={18}/> عرض الهيكل التنظيمي</Link></div></div>{homepageVolunteers.length>0&&<div className="grid">{homepageVolunteers.map(v=><VolunteerCard key={v.slug} volunteer={v}/>)}</div>}</div></section>
  <section className="section"><div className="container"><GratitudeWall compact/></div></section>
  <section className="section"><div className="container"><DailyQuestion compact/></div></section>

  <section className="section sol-weather-home"><div className="container"><HamaWeather compact /><div className="sol-weather-home-link"><Link href="/weather" className="btn secondary">عرض توقعات الأسبوع ←</Link></div></div></section>

  <section className="v4-section-intro" aria-label="رسالة الفريق"><div className="container v4-intro-inner"><div><span className="v4-kicker">✦ شباب يصنعون التغيير</span><h2>طاقتنا اليوم، <span>أثر مجتمعنا غداً.</span></h2><p>نحوّل الأفكار الصغيرة إلى مبادرات حقيقية، ونجمع الشغف والمهارات والعمل الجماعي في مكان واحد. تعرّف على الفريق وكن جزءاً من الحكاية.</p><div className="v4-intro-pills"><span>✳ مبادرات على الأرض</span><span>✳ فرق متخصصة</span><span>✳ أثر قابل للقياس</span></div></div><div className="v4-orbit" aria-hidden="true"><div className="v4-orbit-center"><span>SOL ✦</span></div><span className="v4-orbit-bubble one">💚 نتطوّع</span><span className="v4-orbit-bubble two">⚡ نبتكر</span><span className="v4-orbit-bubble three">✨ نترك أثراً</span></div></div></section>

  <SolAnimatedStats active={active} teams={teams} completed={completed} hours={hours ? `${hours.value}${hours.suffix||''}` : settings.founded_at} hoursLabel={hours ? 'ساعات تطوعية' : 'تاريخ التأسيس'} />

  <div className="banner-strip"><div className="container"><span>عطاء • تنظيم • أثر مستدام</span><span>{settings.location} • {settings.phone} • @{settings.instagram}</span></div></div>

  <section id="about" className="section"><div className="container"><div className="section-head"><div><span className="section-kicker">من نحن؟</span><h2>التطوع عندنا منظومة، لا مجرد نشاط عابر</h2><p className="muted">نعمل ضمن أدوار واضحة ونوثق المبادرات والمتطوعين حتى يبقى الأثر قابلاً للقياس والتطوير.</p></div></div><div className="grid"><div className="card feature-card"><HeartHandshake/><h3>خدمة مجتمعية</h3><p className="muted">مبادرات اجتماعية وتنموية تستجيب للحاجة وتُنفّذ بروح الفريق.</p></div><div className="card feature-card"><Network/><h3>تنظيم واضح</h3><p className="muted">إدارة، منسقون، فرق اختصاصية ومتطوعون ضمن مسار مسؤوليات مفهوم.</p></div><div className="card feature-card"><BarChart3/><h3>أثر قابل للمتابعة</h3><p className="muted">نوثق الأعمال والساعات والمستفيدين ونحوّل النشاط إلى معرفة تساعدنا على التحسن.</p></div></div></div></section>

  <section className="section volunteer-journey-section"><div className="container"><div className="section-head"><div><span className="section-kicker">رحلة المتطوع</span><h2>ثلاث مراحل واضحة من الاهتمام إلى المشاركة</h2></div><Link className="btn" href="/join">ابدأ طلبك</Link></div><div className="journey-grid"><article className="journey-card"><span>01</span><h3>أرسل طلبك</h3><p>بدون إنشاء حساب. أخبرنا عن مهاراتك ودافعك وأوقات تفرغك.</p></article><article className="journey-card"><span>02</span><h3>مراجعة الإدارة</h3><p>تصل بياناتك مباشرة إلى لوحة الإدارة ليتم فرزها وتوثيق الملاحظات.</p></article><article className="journey-card"><span>03</span><h3>التواصل والانضمام</h3><p>عند توفر الفرصة المناسبة، يتواصل الفريق معك ويحدد الخطوة التالية.</p></article></div></div></section>

  <section id="structure" className="section section-warm"><div className="container"><div className="section-head"><div><span className="section-kicker">الهيكل التنظيمي</span><h2>كل شخص يعرف دوره ومسؤوليته</h2></div></div><div className="grid">{teamDepartments.map(d=><div className="card structure-card" key={d.title}><h3>{d.title}</h3><p className="muted">{d.description}</p><div className="pill-row">{d.roles.map(r=><span className="pill" key={r}>{r}</span>)}</div></div>)}</div></div></section>

  <section id="teams" className="section"><div className="container"><div className="section-head"><div><span className="section-kicker">فرق العمل</span><h2>اختصاصات مختلفة لهدف واحد</h2><p className="muted">يختار المتطوع المجال الأقرب لمهاراته، مع مرونة التعاون بين الفرق حسب الحاجة.</p></div></div><div className="grid">{fieldTeams.map(t=><div className="card team-card" key={t.name}><Leaf/><h3>{t.name}</h3><p className="muted">{t.text}</p></div>)}</div></div></section>

  <section className="section section-warm"><div className="container"><div className="section-head"><div><span className="section-kicker">من الميدان</span><h2>آخر أعمال الفريق</h2><p className="muted">المبادرات المنشورة من لوحة الإدارة تظهر هنا مباشرة.</p></div><Link className="btn secondary" href="/blog"><Newspaper size={18}/> كل الأعمال</Link></div><div className="grid">{latest.map(item=><article className="card post-card" key={item.slug}><div className="post-image"><Image src={item.image_url} alt={item.title} width={520} height={320}/></div><div className="post-content"><span className={`pill status-${item.status}`}>{item.status==='completed'?'منجز':item.status==='in_progress'?'قيد التنفيذ':'مخطط'}</span><h3>{item.title}</h3><p className="muted">{item.excerpt}</p><Link className="text-link" href={`/blog/${item.slug}`}>قراءة التفاصيل <ArrowLeft size={16}/></Link></div></article>)}</div></div></section>

  <SolFieldGallery items={initiatives.filter(i=>Boolean(i.image_url)).slice(0,9).map(i=>({title:i.title,image:i.image_url,href:`/blog/${i.slug}`}))}/>

  {initiatives.length>0&&<section className="section sol-v21-timeline-section" aria-label="مسيرة المبادرات"><div className="container"><div className="section-head"><div><span className="section-kicker">رحلتنا</span><h2>محطات من أعمال الفريق</h2><p className="muted">أبرز المبادرات المنشورة من لوحة الإدارة.</p></div><Link className="btn secondary" href="/blog">كل المبادرات</Link></div><div className="sol-v21-timeline">{initiatives.slice(0,5).map((i,n)=><Link href={`/blog/${i.slug}`} className="sol-v21-timeline-item" key={i.slug}><span className="sol-v21-timeline-index">{String(n+1).padStart(2,'0')}</span><span className="sol-v21-timeline-copy"><strong>{i.title}</strong><small>{i.excerpt}</small></span><ArrowLeft size={18}/></Link>)}</div></div></section>}


  <section className="section final-cta"><div className="container final-cta-card"><div><span className="section-kicker">لديك وقت أو مهارة؟</span><h2>حوّلها إلى أثر يبقى</h2><p>{settings.join_intro}</p></div><Link className="btn yellow" href="/join">أرسل طلب الانضمام <ArrowLeft size={18}/></Link></div></section>
  <DonationSupport/>
 </main>
}
