import { expect, test, vi } from 'vitest'
import { createStorageSafety } from './storageSafety'

const isCount = (value: unknown): value is { count: number } => Boolean(value) && typeof value === 'object' && !Array.isArray(value) && typeof (value as { count?: unknown }).count === 'number'

test('invalid JSON and invalid schema pause writes while preserving raw bytes', () => {
  const raw = '{"count":"wrong"}'
  const storage = { getItem: vi.fn(() => raw), setItem: vi.fn() }
  const safety = createStorageSafety(storage)
  expect(safety.read('lexora:settings', { count: 0 }, isCount).value).toEqual({ count: 0 })
  expect(safety.isWritePaused()).toBe(true)
  expect(safety.issues()).toEqual(['invalid'])
  expect(safety.rawEntries()).toEqual([{ key: 'lexora:settings', raw }])
  expect(storage.setItem).not.toHaveBeenCalled()
})

test('getter refusal pauses without automatically removing or saving data', () => {
  const getItem = vi.fn(() => { throw new Error('blocked') })
  const removeItem = vi.fn()
  const setItem = vi.fn()
  const safety = createStorageSafety({ getItem, setItem })
  expect(safety.read('lexora:progress', {}, value => typeof value === 'object' && value !== null)).toMatchObject({ value: {}, source: 'unavailable' })
  expect(safety.isWritePaused()).toBe(true)
  expect(safety.rawEntries()).toEqual([{ key: 'lexora:progress', raw: null }])
  expect(setItem).not.toHaveBeenCalled()
  expect(removeItem).not.toHaveBeenCalled()
})

test('valid legacy data is returned with a migration request but is not written during read', () => {
  const values = new Map([['legacy', JSON.stringify({ count: 2 })]])
  const setItem = vi.fn((key: string, value: string) => values.set(key, value))
  const safety = createStorageSafety({ getItem: (key: string) => values.get(key) ?? null, setItem })
  expect(safety.read('current', { count: 0 }, isCount, 'legacy')).toMatchObject({ value: { count: 2 }, source: 'legacy', migration: { key: 'current', value: { count: 2 } } })
  expect(setItem).not.toHaveBeenCalled()
  expect(safety.isWritePaused()).toBe(false)
})

test('write failures are surfaced as a paused safety issue', () => {
  const safety = createStorageSafety({ getItem: () => null, setItem: vi.fn() })
  safety.reportWriteFailure('lexora:progress')
  expect(safety.isWritePaused()).toBe(true)
  expect(safety.issues()).toContain('write-failed')
})
