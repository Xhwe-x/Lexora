import { expect, test } from 'vitest'
import { DESKTOP_TYPING_SHORTCUTS, WEB_TYPING_SHORTCUTS } from './shortcuts'

test.each([
  ['Ctrl+\'', 'play'],
  ['Ctrl+M', 'mastered'],
  ['Enter', 'check'],
  ['Ctrl+;', 'reveal']
] as const)('web and desktop keep shared shortcut %s -> %s', (key, action) => {
  expect(WEB_TYPING_SHORTCUTS).toContainEqual({ key, action })
  expect(DESKTOP_TYPING_SHORTCUTS).toContainEqual({ key, action })
})

test('web uses Alt+N and never claims Ctrl+N', () => {
  expect(WEB_TYPING_SHORTCUTS).toContainEqual({ key: 'Alt+N', action: 'new' })
  expect(WEB_TYPING_SHORTCUTS).not.toContainEqual({ key: 'Ctrl+N', action: 'new' })
})

test('desktop uses Ctrl+N and never claims Alt+N', () => {
  expect(DESKTOP_TYPING_SHORTCUTS).toContainEqual({ key: 'Ctrl+N', action: 'new' })
  expect(DESKTOP_TYPING_SHORTCUTS).not.toContainEqual({ key: 'Alt+N', action: 'new' })
})
