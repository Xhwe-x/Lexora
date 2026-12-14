import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { currentTheme, initTheme } from '../../lib/theme'
import { ThemeToggle } from './ThemeToggle'
import { STORAGE_KEYS } from '../../lib/storageKeys'

afterEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#F5F5F7')
})

beforeEach(() => {
  const meta = document.querySelector('meta[name="theme-color"]') ?? document.head.appendChild(document.createElement('meta'))
  meta.setAttribute('name', 'theme-color')
  meta.setAttribute('content', '#F5F5F7')
})

test('theme toggle persists raw light/dark values and updates the theme-color meta', async () => {
  const user = userEvent.setup()
  localStorage.setItem(STORAGE_KEYS.theme, 'dark')
  initTheme()
  const view = render(<ThemeToggle />)
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#000000')
  await user.click(screen.getByRole('button', { name: '切换至浅色外观' }))
  expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('light')
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#F5F5F7')

  view.unmount()
  render(<ThemeToggle />)
  expect(screen.getByRole('button', { name: '切换至深色外观' })).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('light')
})

test('invalid stored theme does not become an arbitrary document theme', () => {
  localStorage.setItem(STORAGE_KEYS.theme, 'sepia')
  initTheme()
  render(<ThemeToggle />)
  expect(document.documentElement.dataset.theme).toBeUndefined()
  expect(['light', 'dark']).toContain(currentTheme())
  expect(screen.getByRole('button', { name: currentTheme() === 'light' ? '切换至深色外观' : '切换至浅色外观' })).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('sepia') // boot ignores invalid values without overwriting data
})
