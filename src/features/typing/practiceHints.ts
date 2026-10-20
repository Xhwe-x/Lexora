import { SENTENCE_ROLE_LABELS, getReviewedAnalysis, type SentenceAnalysis } from '../sentences/analysis'
import type { Word } from '../words/types'
import type { AssistKind } from '../../learning/types'

type PracticeHintBase = Readonly<{
  level: 1 | 2 | 3 | 4 | 5 | 6
  label: string
  assist: Extract<AssistKind, 'length' | 'first-letter' | 'part-of-speech' | 'context' | 'sentence-role' | 'answer'>
}>

export type PracticeHint = PracticeHintBase & (
  | Readonly<{ available: true; content: string; unavailableReason?: never }>
  | Readonly<{ available: false; content?: never; unavailableReason: string }>
)

function unavailable(level: PracticeHint['level'], label: string, assist: PracticeHint['assist'], unavailableReason: string): PracticeHint {
  return { level, label, assist, available: false, unavailableReason }
}

function escapeForWordMatch(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function maskWholeTarget(source: string, target: string): string | undefined {
  if (!target) return undefined
  const matcher = new RegExp(`(^|[^A-Za-z])(${escapeForWordMatch(target)})(?=$|[^A-Za-z])`, 'gi')
  let matched = false
  const masked = source.replace(matcher, (_whole, prefix: string) => {
    matched = true
    return `${prefix}_____`
  })
  return matched && !masked.toLocaleLowerCase().includes(target.toLocaleLowerCase()) ? masked : undefined
}

function contextHint(word: Word): PracticeHint {
  const collocation = word.collocations?.find(item => typeof item === 'string' && item.trim() && !item.toLocaleLowerCase().includes(word.en.toLocaleLowerCase()))
  if (collocation) return { level: 4, label: '语境', assist: 'context', available: true, content: `搭配：${collocation}` }

  for (const source of word.collocations ?? []) {
    if (typeof source !== 'string' || !source.trim()) continue
    const masked = maskWholeTarget(source, word.en)
    if (masked) return { level: 4, label: '语境', assist: 'context', available: true, content: `搭配：${masked}` }
  }
  const maskedExample = maskWholeTarget(word.example, word.en)
  if (maskedExample) return { level: 4, label: '语境', assist: 'context', available: true, content: `例句：${maskedExample}` }
  return unavailable(4, '语境', 'context', '没有可安全展示的语境')
}

function sentenceRoleHint(word: Word, analysis: SentenceAnalysis | undefined): PracticeHint {
  const reviewed = getReviewedAnalysis(analysis, word.example)
  const target = reviewed?.targets?.find(item => item.wordId === word.id && reviewed.sentence.slice(item.start, item.end).trim().length > 0)
  const role = target && reviewed?.spans.find(item => item.id === target.roleId)
  if (!role) return unavailable(5, '句子成分', 'sentence-role', '例句尚未完成人工校对')
  return { level: 5, label: '句子成分', assist: 'sentence-role', available: true, content: `目标词所在片段：${SENTENCE_ROLE_LABELS[role.kind]}` }
}

/** Six progressive manual-typing hints sourced only from word data and reviewed annotations. */
export function getPracticeHints(word: Word, analysis?: SentenceAnalysis): readonly PracticeHint[] {
  const partOfSpeech = word.meanings?.map(meaning => meaning.partOfSpeech?.trim()).find(Boolean)
  return [
    word.en ? { level: 1, label: '词长', assist: 'length', available: true, content: `${word.en.length} 个字母` } : unavailable(1, '词长', 'length', '没有可用的单词'),
    word.en ? { level: 2, label: '首字母', assist: 'first-letter', available: true, content: word.en[0] } : unavailable(2, '首字母', 'first-letter', '没有可用的单词'),
    partOfSpeech ? { level: 3, label: '词性', assist: 'part-of-speech', available: true, content: partOfSpeech } : unavailable(3, '词性', 'part-of-speech', '没有已录入的词性'),
    contextHint(word),
    sentenceRoleHint(word, analysis),
    word.en ? { level: 6, label: '答案', assist: 'answer', available: true, content: word.en } : unavailable(6, '答案', 'answer', '没有可用的单词')
  ]
}
