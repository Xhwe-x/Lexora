export type TypingShortcutAction = 'play' | 'mastered' | 'new' | 'reveal' | 'check'
export type TypingShortcut = { key: string; action: TypingShortcutAction }

const shared: readonly TypingShortcut[] = [
  { key: "Ctrl+'", action: 'play' },
  { key: 'Ctrl+M', action: 'mastered' },
  { key: 'Enter', action: 'check' },
  { key: 'Ctrl+;', action: 'reveal' }
]

/** Static platform mappings; platform detection belongs to the Phase 2 boundary. */
export const WEB_TYPING_SHORTCUTS: readonly TypingShortcut[] = [...shared, { key: 'Alt+N', action: 'new' }]
export const DESKTOP_TYPING_SHORTCUTS: readonly TypingShortcut[] = [...shared, { key: 'Ctrl+N', action: 'new' }]
