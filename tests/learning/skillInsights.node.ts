import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSkillInsights } from '../../src/learning/skillInsights.ts'
import type { ReviewEvent } from '../../src/learning/reviewHistory.ts'

let eventCounter = 0

function event(overrides: Partial<ReviewEvent> = {}): ReviewEvent {
  return {
    id: `event-${++eventCounter}`,
    wordId: 'ability',
    at: '2026-09-01T10:00:00.000Z',
    source: 'practice',
    reviewReason: 'manual',
    exerciseType: 'typing',
    skill: 'recall',
    result: 'pass',
    attempt: 0,
    ...overrides
  }
}

function insightFor(history: ReviewEvent[], skill: ReviewEvent['skill'] = 'recall') {
  return buildSkillInsights(history).find(item => item.skill === skill)!
}

test('skill evidence is conservative and excludes ungraded intro events', () => {
  const intro = event({ exerciseType: 'intro', skill: undefined })
  const insight = insightFor([intro])

  assert.equal(insight.evidenceCount, 0)
  assert.equal(insight.state, 'insufficient')
})

test('fewer than three observations remain insufficient', () => {
  const insight = insightFor([event(), event({ id: 'two' })])
  assert.equal(insight.evidenceCount, 2)
  assert.equal(insight.state, 'insufficient')
})

test('three recent failures mark a skill as needs-work', () => {
  const insight = insightFor([
    event({ id: 'one', result: 'fail' }),
    event({ id: 'two', result: 'fail' }),
    event({ id: 'three', result: 'fail' })
  ])
  assert.equal(insight.evidenceCount, 3)
  assert.equal(insight.recentFailures, 3)
  assert.equal(insight.state, 'needs-work')
})

test('mixed recent evidence is reported as developing', () => {
  const insight = insightFor([
    event({ id: 'one', result: 'pass' }),
    event({ id: 'two', result: 'fail' }),
    event({ id: 'three', result: 'pass' })
  ])
  assert.equal(insight.state, 'developing')
  assert.equal(insight.recentFailures, 1)
})

test('consistent evidence is reported as stable', () => {
  const insight = insightFor([
    event({ id: 'one', result: 'pass' }),
    event({ id: 'two', result: 'pass' }),
    event({ id: 'three', result: 'pass' })
  ])
  assert.equal(insight.state, 'stable')
})

test('insights only count events whose skill matches the insight dimension', () => {
  const insight = insightFor([
    event({ id: 'meaning', exerciseType: 'choice', skill: 'meaning' }),
    event({ id: 'context', exerciseType: 'cloze', skill: 'context' }),
    event({ id: 'recall' })
  ])
  assert.equal(insight.evidenceCount, 1)
  assert.equal(insight.state, 'insufficient')
})

test('manual assisted passes are excluded while assisted failures remain evidence', () => {
  const insight = insightFor([
    event({ id: 'manual-assisted', assists: ['length'], independent: false }),
    event({ id: 'pass-two' }),
    event({ id: 'pass-three' })
  ])
  assert.equal(insight.evidenceCount, 2)
  assert.equal(insight.state, 'insufficient')

  const failures = insightFor([
    event({ id: 'fail-one', result: 'fail', assists: ['length'], independent: false }),
    event({ id: 'fail-two', result: 'fail', assists: ['answer'], independent: false }),
    event({ id: 'fail-three', result: 'fail', assists: ['first-letter'], independent: false })
  ])
  assert.equal(failures.evidenceCount, 3)
  assert.equal(failures.recentFailures, 3)
  assert.equal(failures.state, 'needs-work')
})

test('legacy events without independent metadata still count, and non-manual assisted passes count', () => {
  const legacy = insightFor([event({ id: 'legacy-one' }), event({ id: 'legacy-two' }), event({ id: 'legacy-three' })])
  assert.equal(legacy.evidenceCount, 3)
  assert.equal(legacy.state, 'stable')

  const nonManual = insightFor([
    event({ id: 'reader-one', reviewReason: 'reader', assists: ['length'], independent: false }),
    event({ id: 'reader-two', reviewReason: 'reader', assists: ['first-letter'], independent: false }),
    event({ id: 'reader-three', reviewReason: 'reader', assists: ['answer'], independent: false })
  ])
  assert.equal(nonManual.evidenceCount, 3)
  assert.equal(nonManual.state, 'stable')
})

test('free typing supplies spelling and recall evidence once; assisted passes supply neither', () => {
  const history = [
    event({ skill: 'spelling', independent: true }),
    event({ skill: 'spelling', result: 'fail', independent: false }),
    event({ skill: 'spelling', independent: false, assists: ['length'] }),
    event({ skill: 'recall' })
  ]
  assert.equal(insightFor(history, 'spelling').evidenceCount, 2)
  assert.equal(insightFor(history, 'recall').evidenceCount, 3)
  assert.equal(insightFor(history, 'spelling').recentFailures, 1)
  assert.equal(insightFor(history, 'recall').recentFailures, 1)
  assert.equal(insightFor(history, 'meaning').evidenceCount, 0)
})
