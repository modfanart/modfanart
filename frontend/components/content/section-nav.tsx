'use client';

import { useEffect, useState } from 'react';

import { cn } from '@/lib/utils';

/**
 * Sticky in-page navigation for content pages (Overview · Prizes · Rules …).
 * Unlike hidden tabs, every section stays on the page (good for search engines
 * and for people who just scroll); the bar jumps between them and highlights
 * the one you're reading.
 */
export function SectionNav({ sections }: { sections: { id: string; label: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id);

  useEffect(() => {
    const els = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => !!el);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      // The band just below the sticky headers counts as "being read".
      { rootMargin: '-140px 0px -60% 0px' }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [sections]);

  return (
    <nav
      aria-label="On this page"
      className="sticky top-[var(--nav-h)] z-20 -mx-4 border-b bg-background/95 px-4 backdrop-blur md:mx-0 md:px-0"
    >
      <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={active === s.id ? 'true' : undefined}
              className={cn(
                'inline-block whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors',
                active === s.id
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
