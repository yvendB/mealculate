import { Icon } from './Icon.tsx'
import type { Texts } from './texts/en.ts'

export const GEAR =
  'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'

/** The pages with their address and icon. */
const TABS = [
  {
    page: '',
    text: 'mealsPage',
    icon: 'M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3zm0 0v7',
  },
  {
    page: '#pantry',
    text: 'pantry',
    icon: 'M5 6a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM5 10h14M15 6v1M15 14v3',
  },
  { page: '#settings', text: 'settings', icon: GEAR },
  {
    page: '#account',
    text: 'account',
    icon: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  },
] as const

/** Switches between the pages: at the bottom of a phone, at the top of a wide screen. */
export function Tabs({ page, t }: { page: string; t: Texts }) {
  // An unknown address shows the start page.
  const current = TABS.find((tab) => tab.page === page) ?? TABS[0]
  return (
    <nav className="tabs">
      {TABS.map((tab) => (
        <a
          key={tab.page}
          href={tab.page || '#'}
          aria-current={tab === current ? 'page' : undefined}
        >
          <Icon path={tab.icon} />
          {t[tab.text]}
        </a>
      ))}
    </nav>
  )
}
