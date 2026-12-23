// public/theme.js sets the first theme; this changes it when the header button is pressed.
type Theme = 'light' | 'dark'

// the latest choice: the page itself changes a moment later while a transition is starting
let wanted: Theme | undefined

/** Far enough from the button to cover the farthest corner, wherever the button is. */
export const coverRadius = (x: number, y: number, width: number, height: number) =>
  Math.hypot(Math.max(Math.abs(x), Math.abs(width - x)), Math.max(Math.abs(y), Math.abs(height - y)))

// While a transition runs the browser sends mouse presses to <html>, not to the button under them.
let spreading: { button: Element; transition: ViewTransition } | undefined
const pressedThrough = (event: MouseEvent) => {
  if (!spreading || event.target !== document.documentElement) return
  const { left, right, top, bottom } = spreading.button.getBoundingClientRect()
  const { clientX: x, clientY: y } = event
  if (x >= left && x <= right && y >= top && y <= bottom) toggleTheme(spreading.button)
}

export function toggleTheme(button: Element) {
  const root = document.documentElement
  wanted = (wanted ?? root.dataset.theme) === 'dark' ? 'light' : 'dark'
  try {
    localStorage.setItem('theme', wanted)
  } catch {
    // blocked storage: the choice lasts until the page closes
  }
  const apply = () => {
    root.dataset.theme = wanted
  }
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return apply()

  const { left, top, width, height } = button.getBoundingClientRect()
  const x = left + width / 2
  const y = top + height / 2
  root.style.setProperty('--spread-x', `${x}px`)
  root.style.setProperty('--spread-y', `${y}px`)
  root.style.setProperty('--spread-radius', `${coverRadius(x, y, window.innerWidth, window.innerHeight)}px`)
  // a newer press skips this transition; apply still runs, and the skip is not an error
  const transition = document.startViewTransition(apply)
  transition.ready.catch(() => {})
  spreading = { button, transition }
  root.addEventListener('click', pressedThrough)
  const done = () => {
    if (spreading?.transition !== transition) return
    spreading = undefined
    root.removeEventListener('click', pressedThrough)
  }
  transition.finished.then(done, done)
}
