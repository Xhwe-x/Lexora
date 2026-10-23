import { expect, test } from 'vitest'
import { hashForRoute, readHashRoute } from './hashRoute'

test.each([
  ['#/', { kind: 'page', page: 'home' }],
  ['#/words/', { kind: 'page', page: 'words' }],
  ['#/reader', { kind: 'page', page: 'reader' }],
  ['#/review', { kind: 'page', page: 'review' }],
  ['#/my', { kind: 'page', page: 'my' }],
  ['#/study', { kind: 'study' }],
  ['#/session', { kind: 'session' }],
  ['#/placement', { kind: 'placement' }],
  ['#/sentences', { kind: 'sentences' }],
] as const)('reads the supported route %s', (hash, route) => {
  expect(readHashRoute(hash)).toEqual(route)
})

test('unknown hashes fail closed to the home page', () => {
  expect(readHashRoute('#/unsupported')).toEqual({ kind: 'page', page: 'home' })
  expect(hashForRoute({ kind: 'page', page: 'home' })).toBe('#/')
})

test('serializes every route without inventing a second URL shape', () => {
  expect(hashForRoute({ kind: 'page', page: 'words' })).toBe('#/words')
  expect(hashForRoute({ kind: 'page', page: 'reader' })).toBe('#/reader')
  expect(hashForRoute({ kind: 'page', page: 'review' })).toBe('#/review')
  expect(hashForRoute({ kind: 'page', page: 'my' })).toBe('#/my')
  expect(hashForRoute({ kind: 'study' })).toBe('#/study')
  expect(hashForRoute({ kind: 'session' })).toBe('#/session')
  expect(hashForRoute({ kind: 'placement' })).toBe('#/placement')
  expect(hashForRoute({ kind: 'sentences' })).toBe('#/sentences')
})
