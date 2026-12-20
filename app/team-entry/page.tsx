import type { Metadata } from 'next';
import TeamEntry from '@/components/TeamEntry';

// Standalone, unlinked page: not in the nav/footer/sitemap, and asks search engines to skip it.
export const metadata: Metadata = {
  title: 'نموذج إضافة المتطوعين',
  robots: { index: false, follow: false, nocache: true }
};
export const dynamic = 'force-static';

export default function TeamEntryPage() {
  return <TeamEntry />;
}
