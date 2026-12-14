import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const read = (path: string) => readFileSync(path, 'utf8')
const shell = read('src/styles/shell.css')
const retired = ['appShell--home', 'brandMark', 'sidebarNote', 'sidebarProfile', 'glassSidebar', 'sidebarNavIndicator', 'textButton', 'trackCard', 'sentenceCard', 'ghostButton', 'switchButton', 'soundButton', 'countControl']
const token = (name: string) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`)

test('the compact shell has no retired class hooks in styles or JSX', () => {
  assert.ok(shell.trimEnd().split(/\r?\n/).length < 140, 'shared shell stays small')
  const cssFiles = ['shell', 'glass', 'home', 'review'].map(name => [name, read(`src/styles/${name}.css`)] as const)
  const jsxFiles = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter(name => name.endsWith('.tsx')).map(name => [name, read(join('src', name))] as const)
  for (const name of retired) {
    for (const [file, css] of cssFiles) assert.doesNotMatch(css, new RegExp(`\\.${token(name).source}`), `${name} in ${file}.css`)
    for (const [file, jsx] of jsxFiles) assert.doesNotMatch(jsx, token(name), `${name} in ${file}`)
  }
})

test('route-local styles replace the removed shell rules', () => {
  for (const [name, selectors] of [
    ['reader', ['sheetHandle', 'contextBlock', 'savedLearningState', 'dictionaryUnavailable', 'readingText', 'editorBackdrop']],
    ['review', ['focusIcon']],
    ['session', ['studyExample']],
  ] as const) {
    const route = read(`src/styles/${name}.css`)
    for (const selector of selectors) {
      const rule = new RegExp(`\\.${token(selector).source}`)
      assert.match(route, rule)
      assert.doesNotMatch(shell, rule)
    }
  }
})

test('the eight role chip tones use a WCAG AA contrast pairing', () => {
  const css = read('src/styles/immersive.css')
  const foreground = css.match(/\.immersiveReviewRole\s*\{[^}]*?\bcolor:\s*(#[\da-f]{6})\s*;/i)?.[1]
  assert.ok(foreground)
  const channel = (hex: string) => {
    const srgb = parseInt(hex, 16) / 255
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  }
  const luminance = (hex: string) => channel(hex.slice(1, 3)) * 0.2126 + channel(hex.slice(3, 5)) * 0.7152 + channel(hex.slice(5, 7)) * 0.0722
  const ink = luminance(foreground)
  const colors = [...css.matchAll(/--review-(subject|predicate|object|indirect|complement|modifier|adverbial|word):\s*(#[\da-f]{6})\s*;/gi)]
  assert.equal(colors.length, 8)
  for (const [, role, color] of colors) {
    const background = luminance(color)
    const contrast = (Math.max(background, ink) + 0.05) / (Math.min(background, ink) + 0.05)
    assert.ok(contrast >= 4.5, `${role} contrast: ${contrast.toFixed(2)}:1`)
  }
})

test('current menu items have a painted edge, including in forced colors', () => {
  const css = read('src/styles/immersive.css')
  assert.ok(/\.immersivePanelActions button\s*\{[^}]*\bborder:\s*1px solid transparent;/.test(css), 'reserve a border for the current route')
  assert.ok(/\.immersivePanelActions button\[aria-current="page"\]\s*\{[^}]*border-color:\s*var\(--accent\)/.test(css))
  assert.ok(/@media\s*\(forced-colors:\s*active\)\s*\{[^}]*\[aria-current="page"\][^}]*\bHighlight\b/.test(css))
})

test('compact exercises only collapse the top inset when the fixed menu is absent', () => {
  const css = read('src/styles/session.css')
  assert.ok(/:root\[data-typing-compact\]:not\(:has\(\.appMenuTrigger\)\) \.sessionShell\s*\{[^}]*padding-top:\s*8px/.test(css))
  assert.ok(!/:root\[data-typing-compact\] \.sessionShell\s*\{[^}]*padding-top:\s*8px/.test(css))
})

test('reader audio has responsive outer padding without a second inner inset', () => {
  const css = read('src/styles/reader.css')
  assert.ok(/\.readerCurrentSentence\s*\{[^}]*padding:\s*6px 10px/.test(css))
  assert.ok(/@media \(max-width: 620px\)[\s\S]*?\.readerCurrentSentence\s*\{[^}]*padding:\s*8px 10px/.test(css))
  assert.ok(/\.readerCurrentSentence > \.readerAudioControls\s*\{[^}]*padding:\s*0;/.test(css))
})
