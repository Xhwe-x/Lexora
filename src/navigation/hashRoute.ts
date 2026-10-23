import type { Page } from '../components/Sidebar'

export type HashRoute =
  | { kind: 'page'; page: Page }
  | { kind: 'study' }
  | { kind: 'session' }
  | { kind: 'placement' }
  | { kind: 'sentences' }

const pageRoutes: Record<Page, string> = {
  home: '#/',
  words: '#/words',
  reader: '#/reader',
  review: '#/review',
  my: '#/my'
}

export function hashForRoute(route: HashRoute) {
  if (route.kind === 'page') return pageRoutes[route.page]
  return `#/${route.kind}`
}

export function readHashRoute(hash = window.location.hash): HashRoute {
  switch (hash.replace(/^#/, '').replace(/\/+$/, '') || '/') {
    case '/': return { kind: 'page', page: 'home' }
    case '/words': return { kind: 'page', page: 'words' }
    case '/reader': return { kind: 'page', page: 'reader' }
    case '/review': return { kind: 'page', page: 'review' }
    case '/my': return { kind: 'page', page: 'my' }
    case '/study': return { kind: 'study' }
    case '/session': return { kind: 'session' }
    case '/placement': return { kind: 'placement' }
    case '/sentences': return { kind: 'sentences' }
    default: return { kind: 'page', page: 'home' }
  }
}

export function replaceHashRoute(route: HashRoute) {
  const hash = hashForRoute(route)
  if (window.location.hash === hash) return
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`)
}

export function pushHashRoute(route: HashRoute) {
  const hash = hashForRoute(route)
  if (window.location.hash !== hash) window.location.hash = hash
}
