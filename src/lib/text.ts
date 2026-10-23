/**
 * Keeps Chinese-to-English prompts natural without changing the underlying
 * lesson content used for answers or learning state.
 */
export function stripTrailingChineseFullStops(value: string): string {
  return value.replace(/。+$/, '')
}

/** Presentation only: sentence casing never changes the stored or graded text. */
export function capitalizeSentenceInitial(value: string): string {
  return value.replace(/^(\s*["'“‘([{]*)([a-z])/, (_, prefix: string, character: string) => `${prefix}${character.toUpperCase()}`)
}
