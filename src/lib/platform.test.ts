import { beforeEach, expect, test, vi } from 'vitest'

const { isTauriMock } = vi.hoisted(() => ({ isTauriMock: vi.fn() }))

vi.mock('@tauri-apps/api/core', () => ({ isTauri: isTauriMock }))

import { isDesktop } from './platform'

beforeEach(() => isTauriMock.mockClear())

test.each([true, false])('isDesktop delegates to the official isTauri API (%s)', value => {
  isTauriMock.mockReturnValueOnce(value)

  expect(isDesktop()).toBe(value)
  expect(isTauriMock).toHaveBeenCalledOnce()
})
