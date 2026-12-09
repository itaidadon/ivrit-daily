import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router-dom'

const TABS = [
  { to: '/today', key: 'today', icon: '☀️' },
  { to: '/vault', key: 'vault', icon: '💎' },
  { to: '/crossword', key: 'crossword', icon: '🧩' },
  { to: '/profile', key: 'profile', icon: '🌱' },
]

export default function TabBar() {
  const { t } = useTranslation()
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-ink/5 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-xl justify-around">
        {TABS.map((tab) => (
          <li key={tab.key}>
            <NavLink
              to={tab.to}
              className={({ isActive }) => `flex flex-col items-center px-4 py-2 text-xs font-semibold ${isActive ? 'text-pomegranate' : 'text-ink/50'}`}
            >
              <span className="text-xl">{tab.icon}</span>
              {t(`nav.${tab.key}`)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
