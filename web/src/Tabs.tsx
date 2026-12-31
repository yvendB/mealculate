import type { CSSProperties } from 'react'
import { Icon } from './Icon.tsx'
import { TABS } from './pages.ts'
import type { Texts } from './texts/en.ts'
import { useScrolledDown } from './useScrolledDown.ts'

/** Switches between the pages: at the bottom of a phone, at the top of a wide screen. */
export function Tabs({ current, t }: { current: number; t: Texts }) {
  // Only makes a difference on an iPhone, see index.css.
  const small = useScrolledDown(current)
  return (
    <nav className={small ? 'tabs small' : 'tabs'} style={{ '--tab': current } as CSSProperties}>
      {TABS.map((tab, index) => (
        <a
          key={tab.page}
          href={tab.page || '#'}
          aria-label={t[tab.text]}
          title={t[tab.text]}
          aria-current={index === current ? 'page' : undefined}
        >
          <Icon path={tab.icon} />
        </a>
      ))}
    </nav>
  )
}
