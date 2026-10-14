'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AsterMark, BriefcaseIcon, DocIcon, PeopleIcon, PlayIcon } from '@/components/icons';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { href: '/learn', label: 'Lessons', icon: PlayIcon },
  { href: '/study', label: 'Notes and PDFs', icon: DocIcon },
  { href: '/careers', label: 'Careers', icon: BriefcaseIcon },
  { href: '/community', label: 'Community', icon: PeopleIcon },
];

/** The four sections of the app, as pills. The current one is marked, not hidden. */
export function AppLinks({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections" className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {SECTIONS.map(({ href, label, icon: Icon }) => {
        const current = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors',
              current
                ? 'border-ink bg-ink text-ground'
                : 'border-line text-ink-soft hover:border-line-strong hover:text-ink'
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {/* Icon-only on narrow screens, but the name is always read out. */}
            <span className={cn(!current && 'sr-only lg:not-sr-only')}>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** The sticky bar on the Careers and Community pages. */
export function AppHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="panel sticky top-0 z-30 border-x-0 border-t-0">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-medium">
          <AsterMark className="h-5 w-5" />
          <span className="tracking-tight">Aster</span>
        </Link>
        {children}
        <AppLinks className="ml-auto" />
      </div>
    </header>
  );
}
