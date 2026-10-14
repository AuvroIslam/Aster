'use client';

import { InView, InViewStagger, InViewItem } from '@/components/motion/in-view';

const GROUPS: { title: string; note: string; keys: { keys: string[]; action: string }[] }[] = [
  {
    title: 'Anywhere',
    note: 'Every page',
    keys: [
      { keys: ['V'], action: 'Voice command, then say what you want' },
      { keys: ['Tab'], action: 'Move to the next button or link' },
      { keys: ['Esc'], action: 'Stop Aster talking' },
    ],
  },
  {
    title: 'Video lessons',
    note: 'Lessons page',
    keys: [
      { keys: ['Space'], action: 'Play or pause' },
      { keys: ['←', '→'], action: 'Back or forward 5 seconds' },
      { keys: ['S'], action: 'Skip the description' },
      { keys: ['R'], action: 'Repeat the last description' },
      { keys: ['1', '8'], action: 'Ask one of eight set questions' },
      { keys: ['?'], action: 'Hear every shortcut' },
    ],
  },
  {
    title: 'Notes and PDFs',
    note: 'Study page',
    keys: [
      { keys: ['S'], action: 'Next page' },
      { keys: ['W'], action: 'Hold and ask about this page' },
      { keys: ['Esc'], action: 'Stop reading' },
    ],
  },
];

/** The handful of keys that make the whole app usable without a mouse or sight. */
export function Shortcuts() {
  return (
    <section id="shortcuts" className="px-6 pb-28 sm:px-10 sm:pb-36" aria-labelledby="shortcuts-heading">
      <div className="mx-auto max-w-[1180px]">
        <InView preset="blur">
          <p className="label-micro">Keyboard shortcuts</p>
          <h2 id="shortcuts-heading" className="headline mt-5 text-balance text-4xl sm:text-5xl">
            One key for everything.
          </h2>
          <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-ink-soft">
            No mouse, no sight needed. Remember one key,{' '}
            <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[15px] text-ink">V</kbd>{' '}
            , and say what you want. The rest are shortcuts for when you are in a hurry.
          </p>
        </InView>

        <InViewStagger className="mt-14 grid gap-4 md:grid-cols-3" stagger={0.08}>
          {GROUPS.map((group) => (
            <InViewItem key={group.title}>
              <div className="panel h-full rounded-panel p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-[17px] font-medium tracking-tight">{group.title}</h3>
                  <span className="text-xs text-ink-faint">{group.note}</span>
                </div>
                <dl className="mt-5 space-y-3">
                  {group.keys.map((entry) => (
                    <div key={entry.action} className="flex items-center justify-between gap-4">
                      <dt className="flex shrink-0 gap-1">
                        {entry.keys.map((k) => (
                          <kbd
                            key={k}
                            className="min-w-[2rem] rounded-md border border-line-strong bg-surface-raised px-2 py-1 text-center font-mono text-xs text-ink"
                          >
                            {k}
                          </kbd>
                        ))}
                      </dt>
                      <dd className="text-right text-sm text-ink-soft">{entry.action}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </InViewItem>
          ))}
        </InViewStagger>
      </div>
    </section>
  );
}
