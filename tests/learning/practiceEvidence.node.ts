import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ASSIST_KINDS,
  isAssistKind,
  isCurrentAssistance,
  isPracticeEvidence,
  makePracticeEvidence,
  mergeUsedAssists
} from '../../src/learning/practiceEvidence.ts'

test('mergeUsedAssists is immutable, sticky and emits canonical assist order', () => {
  const first = ['answer', 'length'] as const
  const second = ['live-color', 'length'] as const
  const merged = mergeUsedAssists(first, undefined, second)

  assert.deepEqual(merged, ['length', 'live-color', 'answer'])
  assert.deepEqual(first, ['answer', 'length'])
  assert.deepEqual(second, ['live-color', 'length'])
  assert.deepEqual(mergeUsedAssists(merged, []), merged)
  assert.deepEqual(mergeUsedAssists(merged, undefined), merged)
})

test('makePracticeEvidence derives independent status and records answer reveals', () => {
  assert.deepEqual(makePracticeEvidence(true, []), { assists: [], independent: true, revealed: false })
  assert.deepEqual(makePracticeEvidence(true, ['first-letter']), { assists: ['first-letter'], independent: false, revealed: false })
  assert.deepEqual(makePracticeEvidence(false, []), { assists: [], independent: false, revealed: false })
  assert.deepEqual(makePracticeEvidence(false, [], true), { assists: ['answer'], independent: false, revealed: true })
  assert.deepEqual(makePracticeEvidence(true, ['length'], true), { assists: ['length', 'answer'], independent: false, revealed: true })
})

test('practice evidence validators reject unsupported, duplicate and contradictory metadata', () => {
  const valid = makePracticeEvidence(true, ['length'])
  assert.equal(isPracticeEvidence(valid), true)
  assert.equal(isPracticeEvidence({ assists: ['length', 'length'], independent: false, revealed: false }), false)
  assert.equal(isPracticeEvidence({ assists: ['unknown'], independent: false, revealed: false }), false)
  assert.equal(isPracticeEvidence({ assists: ['length', undefined], independent: false, revealed: false }), false)
  assert.equal(isPracticeEvidence({ assists: ['length', 'first-letter', 'live-color', 'answer', 'length'], independent: false, revealed: true }), false)
  assert.equal(isPracticeEvidence({ assists: ['answer'], independent: true, revealed: false }), false)
  assert.equal(isPracticeEvidence({ assists: ['answer'], independent: false, revealed: false }), false)
  assert.equal(isPracticeEvidence({ assists: [], independent: true, revealed: true }), false)
  assert.equal(isPracticeEvidence({ assists: [], independent: true, revealed: false, extra: true }), false)

  assert.equal(isCurrentAssistance({ itemId: 'item-1', assists: ['length', 'answer'] }), true)
  assert.equal(isCurrentAssistance({ itemId: 'item-1', assists: ['answer', 'length'] }), false)
  assert.equal(isCurrentAssistance({ itemId: '', assists: [] }), false)
  assert.equal(isCurrentAssistance({ itemId: 'item-1', assists: ['length', 'length'] }), false)
})

test('new hint evidence appends after the legacy assist order and remains backward compatible', () => {
  assert.deepEqual(ASSIST_KINDS, ['length', 'first-letter', 'live-color', 'answer', 'part-of-speech', 'context', 'sentence-role'])
  assert.equal(isAssistKind('part-of-speech'), true)
  assert.equal(isAssistKind('context'), true)
  assert.equal(isAssistKind('sentence-role'), true)
  assert.equal(isAssistKind('unknown'), false)
  assert.deepEqual(mergeUsedAssists(['sentence-role', 'answer'], ['context', 'part-of-speech', 'length']), [
    'length', 'answer', 'part-of-speech', 'context', 'sentence-role'
  ])
  assert.equal(isPracticeEvidence(makePracticeEvidence(true, ['part-of-speech'])), true)
  assert.equal(isPracticeEvidence({ assists: ['length', 'answer', 'part-of-speech', 'context', 'sentence-role'], independent: false, revealed: true }), true)
  assert.equal(isPracticeEvidence({ assists: ['part-of-speech', 'answer'], independent: false, revealed: true }), false)
  assert.equal(isPracticeEvidence({ assists: ['length', 'context', 'context'], independent: false, revealed: false }), false)
})
