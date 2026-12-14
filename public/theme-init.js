/* global document, window */
// A classic, parser-blocking same-origin script: the React bundle may arrive after first paint.
;(function () {
  const root = document.documentElement
  let preference
  try { preference = window.localStorage.getItem('lexora:theme') } catch { /* System fallback. */ }

  const explicit = preference === 'dark' || preference === 'light'
  if (explicit) root.dataset.theme = preference
  const dark = explicit ? preference === 'dark' : window.matchMedia?.('(prefers-color-scheme: dark)').matches
  const canvas = dark ? '#000000' : '#F5F5F7'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvas)
  root.style.colorScheme = dark ? 'dark' : 'light'
  root.style.backgroundColor = canvas

  // initTheme dispatches this once the application style sheets have taken over.
  window.addEventListener('lexora:theme-change', () => {
    root.style.removeProperty('background-color')
    root.style.removeProperty('color-scheme')
  }, { once: true })
})()
