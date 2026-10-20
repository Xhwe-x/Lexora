import type { SentenceAnalysis, SentenceRoleKind, SentenceRoleSpan } from '../../features/sentences/analysis'

function span(id: string, start: number, end: number, sentence: string, kind: SentenceRoleKind, meaning: string): SentenceRoleSpan {
  return { id, start, end, text: sentence.slice(start, end), kind, meaning }
}

function draft(sentence: string, spans: readonly SentenceRoleSpan[]): SentenceAnalysis {
  return { sentence, reviewed: false, spans }
}

const analyses = new Map<string, SentenceAnalysis>([
  ['I study English every day.', draft('I study English every day.', [span('subject', 0, 1, 'I study English every day.', 'subject', '我'), span('predicate', 2, 7, 'I study English every day.', 'predicate', '学习'), span('object', 8, 15, 'I study English every day.', 'object', '英语'), span('adverbial', 16, 25, 'I study English every day.', 'adverbial', '每天')])],
  ['She likes reading at night.', draft('She likes reading at night.', [span('subject', 0, 3, 'She likes reading at night.', 'subject', '她'), span('predicate', 4, 9, 'She likes reading at night.', 'predicate', '喜欢'), span('gerund', 10, 17, 'She likes reading at night.', 'gerund-phrase', '阅读'), span('adverbial', 18, 26, 'She likes reading at night.', 'adverbial', '在晚上')])],
  ['Can you say that again?', draft('Can you say that again?', [span('auxiliary', 0, 3, 'Can you say that again?', 'auxiliary', '能/可以'), span('subject', 4, 7, 'Can you say that again?', 'subject', '你'), span('predicate', 8, 11, 'Can you say that again?', 'predicate', '说'), span('object', 12, 16, 'Can you say that again?', 'object', '那句话'), span('adverbial', 17, 22, 'Can you say that again?', 'adverbial', '再一次')])],
  ['I do not know what this word means.', draft('I do not know what this word means.', [span('subject', 0, 1, 'I do not know what this word means.', 'subject', '我'), span('predicate', 2, 13, 'I do not know what this word means.', 'negative-predicate', '不知道'), span('object-clause', 14, 34, 'I do not know what this word means.', 'object-clause', '这个词是什么意思')])],
  ['If you practice every day, you will improve.', draft('If you practice every day, you will improve.', [span('conditional-clause', 0, 25, 'If you practice every day, you will improve.', 'conditional-clause', '如果你每天练习'), span('main-clause', 27, 44, 'If you practice every day, you will improve.', 'main-clause', '你会进步')])],
  ['Do not be afraid of making mistakes.', draft('Do not be afraid of making mistakes.', [span('imperative', 0, 19, 'Do not be afraid of making mistakes.', 'imperative', '别害怕'), span('gerund', 20, 36, 'Do not be afraid of making mistakes.', 'gerund-phrase', '犯错误')])]
])

export function getSentenceAnalysis(sentence: string): SentenceAnalysis | undefined { return analyses.get(sentence) }
