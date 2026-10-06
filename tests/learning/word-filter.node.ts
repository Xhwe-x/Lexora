import test from 'node:test'
import assert from 'node:assert/strict'

type WordFilterModule = typeof import('../../src/features/words/filter.ts')

async function loadWordFilter(): Promise<Partial<WordFilterModule>> {
  try {
    return await import('../../src/features/words/filter.ts')
  } catch {
    return {}
  }
}

const now = new Date('2026-08-30T12:00:00.000Z')

const words = [
  { id: 'zebra', en: 'zebra', zh: '斑马', example: '', exampleZh: '', level: 'A1', category: '日常', track: 'daily' },
  { id: 'ability', en: 'ability', zh: '能力', example: '', exampleZh: '', level: 'A2', category: '学习', track: 'shared' },
  { id: 'argument', en: 'argument', zh: '论点', example: '', exampleZh: '', level: 'B1', category: '描述', track: 'exam' },
  { id: 'apple', en: 'apple', zh: '苹果', example: '', exampleZh: '', level: 'A1', category: '日常', track: 'daily' }
] as const

const progress = {
  zebra: { status: 'new', correct: 0, wrong: 0, lastReviewedAt: '2026-08-19T10:00:00.000Z', nextReviewAt: '2026-09-02T10:00:00.000Z' },
  ability: { status: 'learning', correct: 2, wrong: 1, lastReviewedAt: '2026-08-29T10:00:00.000Z', nextReviewAt: '2026-08-31T10:00:00.000Z' },
  argument: { status: 'known', correct: 5, wrong: 0, lastReviewedAt: '2026-08-20T10:00:00.000Z', nextReviewAt: '2026-08-29T10:00:00.000Z' },
  apple: { status: 'learning', correct: 1, wrong: 0, lastReviewedAt: '2026-08-30T11:00:00.000Z', nextReviewAt: '2026-08-30T11:30:00.000Z' }
} as const

const allFilters = { query: '', status: 'all', level: 'all', track: 'all', sort: 'recent' } as const

function ids(value: readonly { id: string }[]) {
  return value.map(item => item.id)
}

function filter(mod: Partial<WordFilterModule>, overrides: Record<string, string> = {}) {
  assert.equal(typeof mod.filterVocabulary, 'function', 'filterVocabulary should exist')
  return mod.filterVocabulary!({ words, progress, now, filters: { ...allFilters, ...overrides } })
}

test('word query matches both English and Chinese text', async () => {
  const mod = await loadWordFilter()
  assert.deepEqual(ids(filter(mod, { query: 'abil' })), ['ability'])
  assert.deepEqual(ids(filter(mod, { query: '能力' })), ['ability'])
})

test('status, level and track filters are applied independently', async () => {
  const mod = await loadWordFilter()
  assert.deepEqual(ids(filter(mod, { status: 'learning' })), ['apple', 'ability'])
  assert.deepEqual(ids(filter(mod, { level: 'B1' })), ['argument'])
  assert.deepEqual(ids(filter(mod, { track: 'exam' })), ['argument'])
})

test('recent sort orders by latest review timestamp', async () => {
  const mod = await loadWordFilter()
  assert.deepEqual(ids(filter(mod, { sort: 'recent' })), ['apple', 'ability', 'argument', 'zebra'])
})

test('due sort orders by the next review timestamp', async () => {
  const mod = await loadWordFilter()
  assert.deepEqual(ids(filter(mod, { sort: 'due' })), ['argument', 'apple', 'ability', 'zebra'])
})

test('alpha sort orders by English headword', async () => {
  const mod = await loadWordFilter()
  assert.deepEqual(ids(filter(mod, { sort: 'alpha' })), ['ability', 'apple', 'argument', 'zebra'])
})

test('empty results are identifiable and clearing filters restores the catalogue', async () => {
  const mod = await loadWordFilter()
  const empty = filter(mod, { query: 'does-not-exist', status: 'known', level: 'B1', track: 'exam' })
  assert.deepEqual(ids(empty), [])
  assert.equal(empty.length, 0)

  assert.equal(typeof mod.clearVocabularyFilters, 'function', 'clearVocabularyFilters should exist')
  const cleared = mod.clearVocabularyFilters!()
  assert.deepEqual(cleared, allFilters)
  assert.deepEqual(ids(mod.filterVocabulary!({ words, progress, now, filters: cleared })), ['apple', 'ability', 'argument', 'zebra'])
})
