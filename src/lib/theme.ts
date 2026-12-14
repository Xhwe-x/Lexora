import { STORAGE_KEYS } from './storageKeys'

export type LexoraTheme = 'light' | 'dark'
export type ThemePreference = LexoraTheme | 'auto'
const darkScheme = '(prefers-color-scheme: dark)'
export const themeChange = 'lexora:theme-change'

function storedTheme(): LexoraTheme | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEYS.theme)
    return value === 'light' || value === 'dark' ? value : null
  } catch { return null }
}

export function currentThemePreference(): ThemePreference {
  const selected = document.documentElement.dataset.theme
  return selected === 'dark' || selected === 'light' ? selected : 'auto'
}

export function currentTheme(): LexoraTheme {
  const selected = currentThemePreference()
  if (selected !== 'auto') return selected
  return window.matchMedia?.(darkScheme).matches ? 'dark' : 'light'
}

export function applyTheme(preference: LexoraTheme | null) {
  if (preference) document.documentElement.dataset.theme = preference
  else delete document.documentElement.dataset.theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', currentTheme() === 'dark' ? '#000000' : '#F5F5F7')
  window.dispatchEvent(new Event(themeChange))
}

export function initTheme() {
  applyTheme(storedTheme())
  window.matchMedia?.(darkScheme).addEventListener?.('change', () => {
    const current = document.documentElement.dataset.theme
    applyTheme(current === 'light' || current === 'dark' ? current : null)
  })
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEYS.theme || event.key === null) applyTheme(storedTheme())
  })
}

export function saveTheme(preference: ThemePreference) {
  try {
    if (preference === 'auto') window.localStorage.removeItem(STORAGE_KEYS.theme)
    else window.localStorage.setItem(STORAGE_KEYS.theme, preference)
  } catch { /* Available for this page session. */ }
  applyTheme(preference === 'auto' ? null : preference)
}
