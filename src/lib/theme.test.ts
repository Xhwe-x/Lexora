import { afterEach, expect, test, vi } from 'vitest'
import { STORAGE_KEYS } from './storageKeys'
import { applyTheme, currentTheme, initTheme, saveTheme } from './theme'

afterEach(() => {
  window.localStorage.removeItem(STORAGE_KEYS.theme)
  delete document.documentElement.dataset.theme
  document.querySelector('meta[name="theme-color"]')?.remove()
  vi.unstubAllGlobals()
})

test('dark system first visit has no forced preference; an explicit light choice wins', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn() }))
  const theme = document.createElement('meta'); theme.name = 'theme-color'; document.head.append(theme)
  initTheme()
  expect(currentTheme()).toBe('dark')
  expect(document.documentElement.dataset.theme).toBeUndefined()
  expect(window.localStorage.getItem(STORAGE_KEYS.theme)).toBeNull()
  expect(theme.content).toBe('#000000')
  saveTheme('light')
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(window.localStorage.getItem(STORAGE_KEYS.theme)).toBe('light')
  expect(theme.content).toBe('#F5F5F7')
  applyTheme(null)
  expect(currentTheme()).toBe('dark')
})

test('the production entry restores stored dark before rendering', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn() }))
  window.localStorage.setItem(STORAGE_KEYS.theme, 'dark')
  initTheme()
  expect(currentTheme()).toBe('dark')
  expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
})
