import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { expect, test } from 'vitest'
import { STORAGE_KEYS } from './storageKeys'

test.each([
  ['dark', false, 'dark'],
  ['light', true, 'light'],
  [null, true, 'dark'],
  ['invalid', false, 'light'],
  ['blocked', true, 'dark']
])('first paint before the application bundle: saved %s, system dark %s', (saved, systemDark, expected) => {
  const { window } = new JSDOM(readFileSync('index.html', 'utf8'), {
    url: 'https://lexora.test/', runScripts: 'outside-only'
  })
  try {
    const { document } = window
    const script = document.head.querySelector('script[src="/theme-init.js"]')
    expect(script, 'load same-origin theme before the deferred React entry').not.toBeNull()
    expect(script.matches('[async], [defer], [type=module]')).toBe(false)
    window.matchMedia = query => ({ matches: systemDark && query === '(prefers-color-scheme: dark)' })
    if (saved === 'blocked') Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('blocked') } })
    else if (saved) window.localStorage.setItem(STORAGE_KEYS.theme, saved)
    window.eval(readFileSync('public/theme-init.js', 'utf8'))
    expect(document.documentElement.dataset.theme).toBe(saved === 'light' || saved === 'dark' ? saved : undefined)
    expect(document.querySelector('meta[name="theme-color"]').content).toBe(expected === 'dark' ? '#000000' : '#F5F5F7')
    expect(window.getComputedStyle(document.documentElement).backgroundColor).toBe(expected === 'dark' ? 'rgb(0, 0, 0)' : 'rgb(245, 245, 247)')
    window.dispatchEvent(new window.Event('lexora:theme-change'))
    expect(document.documentElement.style.backgroundColor).toBe('')
    expect(document.documentElement.style.colorScheme).toBe('')
    if (saved !== 'blocked') expect(window.localStorage.getItem(STORAGE_KEYS.theme)).toBe(saved)
  } finally {
    window.close()
  }
})
