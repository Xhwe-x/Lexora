import { expect, test } from 'vitest'
import { todayKey } from './calendar'

test('todayKey follows the device-local calendar at midnight boundaries', () => {
  expect(todayKey(new Date(2026, 8, 30, 23, 59))).toBe('2026-09-30')
  expect(todayKey(new Date(2026, 9, 1, 0, 1))).toBe('2026-10-01')
})
