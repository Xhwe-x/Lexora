import { expect, test, vi } from 'vitest'
import { loadJson, loadMigratedJson, saveJson } from './storage'

function storage(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed))
  return {
    data,
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { data.set(key, value) }),
  }
}

test('loadJson fails closed on invalid JSON and getter errors', () => {
  const invalid = storage({ value: '{not-json' })
  expect(loadJson('value', { fallback: true }, invalid)).toEqual({ fallback: true })

  const unavailable = { getItem: vi.fn(() => { throw new Error('blocked') }), setItem: vi.fn() }
  expect(loadJson('value', 'fallback', unavailable)).toBe('fallback')
})

test('saveJson reports storage write failures without claiming success', () => {
  const unavailable = { getItem: vi.fn(() => null), setItem: vi.fn(() => { throw new Error('quota') }) }
  expect(saveJson('value', { changed: true }, unavailable)).toBe(false)
})

test('saveJson reports serialization failures without writing partial data', () => {
  const setItem = vi.fn()
  expect(saveJson('value', BigInt(1), { getItem: vi.fn(() => null), setItem })).toBe(false)
  expect(setItem).not.toHaveBeenCalled()
})

test('loadMigratedJson only migrates valid readable legacy data', () => {
  const target = storage({ legacy: JSON.stringify({ count: 3 }) })
  expect(loadMigratedJson('current', 'legacy', { count: 0 }, target)).toEqual({ count: 3 })
  expect(target.data.get('current')).toBe(JSON.stringify({ count: 3 }))

  const invalid = storage({ legacy: '{bad' })
  expect(loadMigratedJson('current', 'legacy', { count: 0 }, invalid)).toEqual({ count: 0 })
  expect(invalid.data.has('current')).toBe(false)
})
