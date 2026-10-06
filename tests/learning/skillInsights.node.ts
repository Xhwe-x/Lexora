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
