import { expect, test, vi } from 'vitest'
import { DESKTOP_TYPING_SHORTCUTS, WEB_TYPING_SHORTCUTS } from '../../features/typing/shortcuts'
import type { TypingShortcutAction } from '../../features/typing/shortcuts'

async function loadBindings(desktop: boolean) {
  vi.resetModules()
  vi.doMock('../../lib/platform', () => ({ isDesktop: () => desktop }))
  return import('./typingShortcutBindings')
}

const eventFor = (key: string) => ({
  key: key.replace(/^Ctrl\+/, '').replace(/^Alt\+/, ''),
  ctrlKey: key.startsWith('Ctrl+'),
  metaKey: false,
  altKey: key.startsWith('Alt+'),
  shiftKey: false,
})

test('desktop activates Ctrl+N, keeps shared labels/actions, and does not consume Alt+N', async () => {
  const bindings = await loadBindings(true)

  expect(bindings.typingShortcutAction(eventFor('Ctrl+N'))).toBe('new')
  expect(bindings.typingShortcutAction(eventFor('Alt+N'))).toBeUndefined()

  for (const shortcut of DESKTOP_TYPING_SHORTCUTS) {
    expect(bindings.typingShortcutAction(eventFor(shortcut.key))).toBe(shortcut.action)
    expect(bindings.typingShortcutLabels[shortcut.action]).toBe(shortcut.key.replaceAll('+', ' + '))
  }
  for (const shortcut of WEB_TYPING_SHORTCUTS.filter(shortcut => shortcut.action !== 'new')) {
    expect(bindings.typingShortcutLabels[shortcut.action]).toBe(shortcut.key.replaceAll('+', ' + '))
  }
})

test('web activates Alt+N, keeps shared labels/actions, and does not consume Ctrl+N', async () => {
  const bindings = await loadBindings(false)

  expect(bindings.typingShortcutAction(eventFor('Alt+N'))).toBe('new')
  expect(bindings.typingShortcutAction(eventFor('Ctrl+N'))).toBeUndefined()

  for (const shortcut of WEB_TYPING_SHORTCUTS) {
    expect(bindings.typingShortcutAction(eventFor(shortcut.key))).toBe(shortcut.action)
    expect(bindings.typingShortcutLabels[shortcut.action]).toBe(shortcut.key.replaceAll('+', ' + '))
  }
})

test('shortcut binding labels cover every declared action exactly once', async () => {
  const bindings = await loadBindings(false)
  const actions = new Set<TypingShortcutAction>(WEB_TYPING_SHORTCUTS.map(shortcut => shortcut.action))

  expect(Object.keys(bindings.typingShortcutLabels).sort()).toEqual([...actions].sort())
})
