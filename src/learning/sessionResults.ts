import type { SessionItem } from './types'

export type SessionWordResult = {
  wordId: string
  coreAttempts: number
  corePasses: number
  retryAttempts: number
  retryPasses: number
  errorAttempts: number
  hadError: boolean
  finalState: 'passed' | 'needs-review'
  /** Explicit fields keep first-pass metrics correct after session restoration. */
  gradedAttempts?: number
  firstGradedCorrect?: boolean
}

export type SessionResults = Record<string, SessionWordResult>

export function recordSessionAttempt(results: SessionResults, item: SessionItem, correct: boolean): SessionResults {
  const previous = results[item.wordId] ?? {
    wordId: item.wordId,
    coreAttempts: 0,
    corePasses: 0,
    retryAttempts: 0,
    retryPasses: 0,
    errorAttempts: 0,
    hadError: false,
    finalState: 'passed' as const,
    gradedAttempts: 0
  }
  const isGraded = item.exerciseType !== 'intro'
  const isRetry = item.source === 'retry'
  const previousGradedAttempts = previous.gradedAttempts ?? previous.coreAttempts + previous.retryAttempts - (previous.coreAttempts >= 3 ? 1 : 0)
  const isFirstGradedAttempt = isGraded && previousGradedAttempts === 0
  const nextGradedAttempts = previousGradedAttempts + (isGraded ? 1 : 0)
  const firstGradedCorrect = previous.firstGradedCorrect ?? (isFirstGradedAttempt ? correct : undefined)
  const next: SessionWordResult = {
    ...previous,
    coreAttempts: previous.coreAttempts + (item.core ? 1 : 0),
    // The legacy core counter must remain bounded by actual core attempts.
    corePasses: previous.corePasses + (item.core && isFirstGradedAttempt && correct ? 1 : 0),
    retryAttempts: previous.retryAttempts + (isRetry ? 1 : 0),
    retryPasses: previous.retryPasses + (isRetry && correct ? 1 : 0),
    errorAttempts: previous.errorAttempts + (isGraded && !correct ? 1 : 0),
    hadError: previous.hadError || (isGraded && !correct),
    finalState: correct ? 'passed' : 'needs-review',
    gradedAttempts: nextGradedAttempts,
    firstGradedCorrect
  }
  return { ...results, [item.wordId]: next }
}

export function summarizeSessionResults(results: SessionResults) {
  const rows = Object.values(results)
  const stepsCompleted = rows.reduce((sum, row) => sum + row.coreAttempts, 0)
  const actualGradedAttempts = rows.reduce((sum, row) => sum + (row.gradedAttempts ?? row.coreAttempts + row.retryAttempts - (row.coreAttempts >= 3 ? 1 : 0)), 0)
  const firstPassCorrect = rows.reduce((sum, row) => sum + (row.firstGradedCorrect === true ? 1 : row.firstGradedCorrect === false ? 0 : row.corePasses), 0)
  const wordsWithErrors = rows.filter(row => row.hadError).length
  const retryAttempts = rows.reduce((sum, row) => sum + row.retryAttempts, 0)
  return {
    coreAttempts: stepsCompleted,
    firstTryCorrect: firstPassCorrect,
    errorAttempts: rows.reduce((sum, row) => sum + row.errorAttempts, 0),
    retryAttempts,
    retriedWords: rows.filter(row => row.retryAttempts > 0).length,
    weakWordIds: rows.filter(row => row.hadError).map(row => row.wordId),
    stepsCompleted,
    gradedAttempts: actualGradedAttempts,
    firstPassCorrect,
    wordsWithErrors
  }
}
