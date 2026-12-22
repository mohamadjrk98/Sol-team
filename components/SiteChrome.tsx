'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

// Hides the public site's header / side panel / footer on standalone pages (the team entry form).
export default function SiteChrome({ header, panel, footer, children }: { header: ReactNode; panel: ReactNode; footer: ReactNode; children: ReactNode }) {
  const pathname = usePathname() || '';
  const standalone = pathname.startsWith('/team-entry') || pathname === '/volunteer-registration';
  if (standalone) return <>{children}</>;
  return <>{header}{children}{footer}{!pathname.startsWith('/admin') && panel}</>;
}
