import { WEB_TYPING_SHORTCUTS, type TypingShortcutAction } from '../../features/typing/shortcuts'

export const typingShortcutLabels = Object.fromEntries(WEB_TYPING_SHORTCUTS.map(binding => [binding.action, binding.key.replaceAll('+', ' + ')])) as Record<TypingShortcutAction, string>

export function typingShortcutAction(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): TypingShortcutAction | undefined {
  if (event.shiftKey || (event.altKey && (event.ctrlKey || event.metaKey))) return undefined
  const key = `${event.ctrlKey || event.metaKey ? 'ctrl+' : event.altKey ? 'alt+' : ''}${event.key.toLowerCase()}`
  return WEB_TYPING_SHORTCUTS.find(binding => binding.key.toLowerCase() === key)?.action
}
