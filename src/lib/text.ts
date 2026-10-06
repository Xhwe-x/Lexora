/**
 * Keeps Chinese-to-English prompts natural without changing the underlying
 * lesson content used for answers or learning state.
 */
export function stripTrailingChineseFullStops(value: string): string {
  return value.replace(/。+$/, '')
}
