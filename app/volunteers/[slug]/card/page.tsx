import { notFound } from 'next/navigation';
import MembershipCard from '@/components/MembershipCard';
import { getMemberCardBySlug, getMemberCardSlugs } from '@/lib/supabase';

export const revalidate = 60;

export async function generateStaticParams() {
  return (await getMemberCardSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }) {
  const card = await getMemberCardBySlug(params.slug);
  return { title: card ? `بطاقة عضوية ${card.full_name}` : 'بطاقة عضوية' };
}

export default async function VolunteerMemberCardPage({ params }: { params: { slug: string } }) {
  const v = await getMemberCardBySlug(params.slug);
  if (!v) notFound();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://sol-team1.vercel.app').replace(/\/$/, '');
  // Card eligibility is separate from profile visibility: if the profile is not published,
  // the QR points at the card page itself instead of a profile that would 404.
  const qrUrl = v.profile_published ? `${siteUrl}/volunteers/${encodeURIComponent(v.slug)}` : `${siteUrl}/volunteers/${encodeURIComponent(v.slug)}/card`;
  return <main className="section print-page">
    <div className="container">
      <div className="section-head no-print"><div><span className="eyebrow dark-label">بطاقة عضوية</span><h2>بطاقة {v.full_name}</h2><p className="muted">يمكنك تحميل البطاقة كملف PDF مباشرة أو طباعتها من الزر المخصص.</p></div></div>
      <MembershipCard volunteer={v} url={qrUrl} />
    </div>
  </main>;
}
