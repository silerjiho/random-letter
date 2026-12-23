import { useSyncExternalStore } from 'react'

// public/theme.js owns the first value; this button reads and changes it
const root = () => document.documentElement
const subscribe = (changed: () => void) => {
  const observer = new MutationObserver(changed)
  observer.observe(root(), { attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, () => root().dataset.theme === 'dark')

  const toggle = () => {
    const next = dark ? 'light' : 'dark'
    root().dataset.themeChosen = 'true'
    root().dataset.theme = next
    try {
      localStorage.setItem('theme', next)
    } catch {
      // blocked storage: the choice lasts until the page closes
    }
  }

  return (
    <button type="button" className="theme-toggle" aria-label="다크 모드" aria-pressed={dark} onClick={toggle}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M14.6 3.4C10 4 6.6 7.800 6.8 12.4 7 17.2 10.900 20.700 15.500 20.500 17.700 20.400 19.500 19.500 20.900 18 16.300 18.200 12.400 15 12.100 10.600 11.900 7.700 12.900 5.200 14.600 3.400Z" />
      </svg>
    </button>
  )
}
