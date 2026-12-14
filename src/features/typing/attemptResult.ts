/** Accepted attempts may contain a graded wrong answer; rejection does not consume the attempt. */
export type AttemptResult = { kind: 'accepted' | 'revealed' | 'empty' | 'mismatch' | 'storage' }

export const STORAGE_RETRY_MESSAGE = '本次作答尚未保存，请检查存储后再按 Enter 重试。'

/** Preserve the boolean/void contract at legacy input boundaries only. */
export function isCommittedAttempt(result: AttemptResult | boolean | void) {
  return typeof result === 'object' ? result.kind === 'accepted' || result.kind === 'revealed' : result !== false
}
