export type SentenceRoleKind =
  | 'subject'
  | 'predicate'
  | 'negative-predicate'
  | 'object'
  | 'object-clause'
  | 'modifier'
  | 'complement'
  | 'indirect-object'
  | 'direct-object'
  | 'predicative'
  | 'adverbial'
  | 'auxiliary'
  | 'conditional-clause'
  | 'main-clause'
  | 'imperative'
  | 'gerund-phrase'

export const SENTENCE_ROLE_LABELS: Readonly<Record<SentenceRoleKind, string>> = {
  subject: '主语',
  predicate: '谓语',
  'negative-predicate': '否定谓语',
  object: '宾语',
  'object-clause': '宾语从句',
  modifier: '修饰语',
  complement: '补语',
  'indirect-object': '间接宾语',
  'direct-object': '直接宾语',
  predicative: '表语',
  adverbial: '状语',
  auxiliary: '助动词',
  'conditional-clause': '条件从句',
  'main-clause': '主句',
  imperative: '祈使结构',
  'gerund-phrase': '动名词短语'
}

export type SentenceRoleSpan = Readonly<{
  id: string
  start: number
  end: number
  text: string
  kind: SentenceRoleKind
  meaning?: string
}>

export type SentenceTarget = Readonly<{
  wordId: string
  start: number
  end: number
  roleId: string
}>

export type SentenceAnalysis = Readonly<{
  sentence: string
  reviewed: boolean
  spans: readonly SentenceRoleSpan[]
  targets?: readonly SentenceTarget[]
  review?: Readonly<{ reviewedBy: string; reviewedAt: string }>
}>

function isSafeRange(start: unknown, end: unknown, length: number) {
  return typeof start === 'number' && typeof end === 'number'
    && Number.isSafeInteger(start) && Number.isSafeInteger(end)
    && start >= 0 && end > start && end <= length
}

function isRoleKind(value: unknown): value is SentenceRoleKind {
  return typeof value === 'string' && Object.hasOwn(SENTENCE_ROLE_LABELS, value)
}

/** Returns only analysis payloads backed by an explicit human review record. */
export function getReviewedAnalysis(analysis: SentenceAnalysis | undefined, expectedSentence: string): SentenceAnalysis | undefined {
  if (!analysis || analysis.reviewed !== true || analysis.sentence !== expectedSentence || !analysis.review) return undefined
  if (typeof analysis.review.reviewedBy !== 'string' || !analysis.review.reviewedBy.trim()
    || typeof analysis.review.reviewedAt !== 'string' || !analysis.review.reviewedAt.trim() || !Number.isFinite(Date.parse(analysis.review.reviewedAt))) return undefined
  if (!Array.isArray(analysis.spans) || analysis.spans.length === 0) return undefined

  const roleIds = new Set<string>()
  for (const span of analysis.spans) {
    if (!span || typeof span !== 'object' || typeof span.id !== 'string' || !span.id || roleIds.has(span.id)
      || typeof span.text !== 'string' || !span.text.trim() || !isRoleKind(span.kind)
      || !isSafeRange(span.start, span.end, analysis.sentence.length)
      || analysis.sentence.slice(span.start, span.end) !== span.text) return undefined
    roleIds.add(span.id)
  }

  if (analysis.targets === undefined) return analysis
  if (!Array.isArray(analysis.targets)) return undefined
  for (const target of analysis.targets) {
    if (!target || typeof target !== 'object' || typeof target.wordId !== 'string' || !target.wordId || typeof target.roleId !== 'string' || !target.roleId
      || !isSafeRange(target.start, target.end, analysis.sentence.length)) return undefined
    const role = analysis.spans.find(span => span.id === target.roleId)
    if (!role || target.start < role.start || target.end > role.end) return undefined
  }
  return analysis
}
