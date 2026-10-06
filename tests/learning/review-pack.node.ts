import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReviewContextByWordId, createArticleReviewPack, isArticleReviewPack } from '../../src/features/reader/reviewPack.ts'
import { createReviewSessionItems } from '../../src/learning/sessionQueue.ts'

test('createArticleReviewPack deduplicates saved words and keeps prompts, progress and elapsed time', () => {
  const pack = createArticleReviewPack({
    contentId: 'article-1',
    title: 'A short article',
    savedWordIds: ['ability', 'ability', 'improve'],
    completedAt: '2026-08-28T10:00:00.000Z',
    elapsedSeconds: 87,
    progress: 100
  })

  assert.deepEqual(pack.savedWordIds, ['ability', 'improve'])
  assert.equal(pack.prompts.length, 2)
  assert.deepEqual(pack.prompts.map(prompt => prompt.type), ['comprehension', 'fill-blank'])
  assert.equal(pack.progress, 100)
  assert.equal(pack.elapsedSeconds, 87)
  assert.equal(isArticleReviewPack(pack), true)
})

const validPack = createArticleReviewPack({
  contentId: 'article-1',
  title: 'A short article',
  savedWordIds: ['ability'],
  completedAt: '2026-08-28T10:00:00.000Z',
  elapsedSeconds: 40,
  progress: 80
})

const invalidValues = [
  { name: 'null', value: null },
  { name: 'unsupported version', value: { ...validPack, version: 2 } },
  { name: 'empty contentId', value: { ...validPack, contentId: '' } },
  { name: 'non-string title', value: { ...validPack, title: 42 } },
  { name: 'non-string saved word ID', value: { ...validPack, savedWordIds: ['ability', 7] } },
  { name: 'empty prompts', value: { ...validPack, prompts: [] } },
  { name: 'malformed prompt', value: { ...validPack, prompts: [{ id: 'bad', type: 'unknown', prompt: '' }] } },
  { name: 'empty completedAt', value: { ...validPack, completedAt: '' } },
  { name: 'non-finite progress', value: { ...validPack, progress: Number.NaN } }
]

for (const scenario of invalidValues) {
  test(`isArticleReviewPack rejects ${scenario.name}`, () => {
    assert.equal(isArticleReviewPack(scenario.value), false)
  })
}

test('optional review-pack restore or refresh helper enforces the requested contentId', async t => {
  const module = await import('../../src/features/reader/reviewPack.ts')
  const helper = module.restoreArticleReviewPack ?? module.refreshArticleReviewPack
  if (typeof helper !== 'function') {
    t.skip('no review-pack restore/refresh helper is currently provided')
    return
  }

  const restored = helper(validPack, 'article-1')
  assert.equal(isArticleReviewPack(restored), true)
  assert.throws(() => helper(validPack, 'different-article'))
})

const reviewWord = { id: 'ability', en: 'ability', zh: '能力', example: 'Ability matters.', exampleZh: '能力很重要。', level: 'A2', category: '学习' } as const

test('reader review pack generates a deterministic cloze for the exact repeated occurrence', () => {
  const text = 'Ability grows with practice. Ability compounds over time.'
  const secondStart = text.lastIndexOf('Ability')
  const pack = createArticleReviewPack({
    contentId: 'repeat-article', title: 'Repeated word', savedWordIds: ['ability', 'ability'], text,
    words: [reviewWord], interactions: [{ token: 'Ability', wordId: 'ability', documentId: 'repeat-article', occurrenceStart: secondStart, contextSentence: 'Ability compounds over time.', lookedUpAt: '2026-08-28T10:00:00.000Z', savedToVocabulary: true }]
  })

  const cloze = pack.prompts.find(prompt => prompt.type === 'cloze')
  assert.ok(cloze)
  assert.equal(cloze?.prompt, '_____ compounds over time.')
  assert.equal(cloze?.answer, 'Ability')
  assert.equal(cloze?.wordId, 'ability')
  assert.equal(cloze?.skill, 'context')
})

test('legacy reader interaction without an occurrence skips an ambiguous repeated target', () => {
  const text = 'Ability and ability both matter.'
  const pack = createArticleReviewPack({
    contentId: 'ambiguous-article', title: 'Ambiguous word', savedWordIds: ['ability'], text,
    words: [reviewWord], interactions: [{ token: 'ability', wordId: 'ability', documentId: 'ambiguous-article', contextSentence: text, lookedUpAt: '2026-08-28T10:00:00.000Z', savedToVocabulary: true }]
  })

  assert.equal(pack.prompts.some(prompt => prompt.type === 'cloze' || prompt.type === 'recall'), false)
})

test('review pack keeps V1 compatibility while validating optional prompt metadata strictly', () => {
  const oldPack = {
    ...validPack,
    prompts: [{ id: 'old', type: 'fill-blank' as const, prompt: 'Remember this expression.' }]
  }
  assert.equal(isArticleReviewPack(oldPack), true)
  const withMetadata = {
    ...oldPack,
    prompts: [{ ...oldPack.prompts[0], type: 'cloze' as const, answer: 'ability', wordId: 'ability', contextSentence: 'Ability matters.', skill: 'context' as const }]
  }
  assert.equal(isArticleReviewPack(withMetadata), true)
  assert.equal(isArticleReviewPack({ ...withMetadata, prompts: [{ ...withMetadata.prompts[0], extra: true }] }), false)
  assert.equal(isArticleReviewPack({ ...withMetadata, prompts: [{ ...withMetadata.prompts[0], skill: 'unknown' }] }), false)
})

test('article review handoff only emits queue-compatible context for saved words', () => {
  const pack = createArticleReviewPack({
    contentId: 'handoff', title: 'Handoff', savedWordIds: ['ability'], prompts: [
      { id: 'understanding', type: 'comprehension', prompt: 'What matters?' },
      { id: 'cloze', type: 'cloze', prompt: '_____ matters.', answer: 'Ability', wordId: 'ability', contextSentence: 'Ability matters.', skill: 'context' }
    ]
  })
  assert.deepEqual(buildReviewContextByWordId(pack, [reviewWord]), {
    ability: { sentence: 'Ability matters.', answer: 'ability', type: 'cloze' }
  })
})

test('article review handoff ignores recall prompts so the reader queue keeps its typing fallback', () => {
  const secondWord = { id: 'improve', en: 'improve', zh: '改善', example: 'Practice helps improve recall.', exampleZh: '练习有助于改善记忆。', level: 'A2', category: '学习' } as const
  const pack = createArticleReviewPack({
    contentId: 'handoff-with-recall', title: 'Handoff with recall', savedWordIds: ['ability', 'improve'], prompts: [
      { id: 'cloze', type: 'cloze', prompt: '_____ matters.', answer: 'Ability', wordId: 'ability', contextSentence: 'Ability matters.', skill: 'context' },
      { id: 'recall', type: 'recall', prompt: '根据语境回忆目标词：Practice helps improve recall.', answer: 'improve', wordId: 'improve', contextSentence: 'Practice helps improve recall.', skill: 'recall' }
    ]
  })

  const contextByWordId = buildReviewContextByWordId(pack, [reviewWord, secondWord])
  assert.deepEqual(contextByWordId, {
    ability: { sentence: 'Ability matters.', answer: 'ability', type: 'cloze' }
  })

  const items = createReviewSessionItems([reviewWord, secondWord], { reason: 'reader', contextByWordId })
  assert.equal(items[0]?.exerciseType, 'cloze')
  assert.equal(items[0]?.skill, 'context')
  assert.equal(items[1]?.exerciseType, 'typing')
  assert.equal(items[1]?.skill, 'recall')
  assert.equal(items[1]?.context, undefined)
})
