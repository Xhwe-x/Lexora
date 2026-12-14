import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('Firefox assessment meter has a distinct track beneath the filled bar', () => {
  const css = readFileSync('src/styles/placement.css', 'utf8')
  const track = css.match(/\.placementSkillScore meter\s*\{[^}]*\bbackground:[^}]*\}/)?.[0] ?? ''
  assert.match(track, /background:\s*var\(--surface-strong\)/)
  assert.match(track, /border:\s*1px solid var\(--line-strong\)/)
  assert.match(css, /meter::-moz-meter-bar\s*\{[^}]*background:\s*var\(--action-color\)/)
})

test('forced colors distinguish every vocabulary growth track from its fill', () => {
  const css = readFileSync('src/styles/my.css', 'utf8')
  const highContrast = css.split(/@media\s*\(forced-colors:\s*active\)/).slice(1).join('')
  assert.match(highContrast, /\.growthRow > div:last-child\s*\{[^}]*border:\s*1px solid ButtonText/)
  const fill = highContrast.match(/\.growthRow\[data-state\] > div:last-child > span\s*\{[^}]*\}/)?.[0] ?? ''
  assert.match(fill, /background:\s*Highlight/)
  assert.match(fill, /forced-color-adjust:\s*none/)
})
