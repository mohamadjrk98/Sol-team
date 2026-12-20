'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

// Hides the public site's header / side panel / footer on standalone pages (the team entry form).
export default function SiteChrome({ header, panel, footer, children }: { header: ReactNode; panel: ReactNode; footer: ReactNode; children: ReactNode }) {
  const standalone = (usePathname() || '').startsWith('/team-entry');
  if (standalone) return <>{children}</>;
  return <>{header}{children}{footer}{panel}</>;
}
