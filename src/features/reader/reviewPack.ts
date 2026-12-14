import type { Word } from '../words/types'
import type { ReviewContextByWordId } from '../../learning/sessionQueue'
import type { SkillDimension } from '../../learning/types'
import type { ReaderWordInteraction } from './state'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { makeContextExercise } from '../../learning/contextExercises.ts'

export type ArticleReviewPromptType = 'comprehension' | 'fill-blank' | 'cloze' | 'recall'

export type ArticleReviewPrompt = {
  id: string
  type: ArticleReviewPromptType
  prompt: string
  answer?: string
  wordId?: string
  contextSentence?: string
  skill?: SkillDimension
}

export type ArticleReviewPack = {
  version: 1
  contentId: string
  title: string
  savedWordIds: string[]
  prompts: ArticleReviewPrompt[]
  completedAt: string
  elapsedSeconds?: number
  progress: number
}

export type ArticleReviewPackInput = {
  contentId: string
  title: string
  savedWordIds: string[]
  completedAt?: string
  elapsedSeconds?: number
  progress?: number
  prompts?: ArticleReviewPrompt[]
  text?: string
  interactions?: ReaderWordInteraction[]
  words?: Word[]
}

type LocatedInteraction = { word: Word; displayedAnswer: string; sentence: string; relativeStart: number }

type TextToken = { normalized: string; start: number; end: number }
type SentenceRange = { sentence: string; start: number; end: number }

function normalizeReaderTextToken(token: string) {
  return token.trim().toLowerCase().replace(/^[^a-z]+|[^a-z'-]+$/g, '')
}

function tokenizeWithOffsets(text: string): TextToken[] {
  const tokens: TextToken[] = []
  for (const match of text.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)) {
    const start = match.index ?? 0
    tokens.push({ normalized: normalizeReaderTextToken(match[0]), start, end: start + match[0].length })
  }
  return tokens
}

function getContextSentenceRangeAt(text: string, offset: number): SentenceRange | null {
  for (const match of text.matchAll(/[^.!?]+[.!?]+|[^.!?]+$/g)) {
    const rawStart = match.index ?? 0
    const rawEnd = rawStart + match[0].length
    if (offset < rawStart || offset >= rawEnd) continue
    const leading = match[0].match(/^\s*/)?.[0].length ?? 0
    const trailing = match[0].match(/\s*$/)?.[0].length ?? 0
    const start = rawStart + leading
    const end = rawEnd - trailing
    return start < end ? { sentence: text.slice(start, end), start, end } : null
  }
  return null
}

function uniqueWordIds(wordIds: string[]) {
  return Array.from(new Set(wordIds.filter(id => Boolean(id.trim()))))
}

function replaceOccurrence(sentence: string, start: number, length: number) {
  return `${sentence.slice(0, start)}_____${sentence.slice(start + length)}`
}

export function recallPromptText(sentence: string, answer: string, meaning?: string) {
  const target = normalizeReaderTextToken(answer)
  // Mask every copy, from the right so repeated words keep their original offsets.
  const masked = tokenizeWithOffsets(sentence).reduceRight((text, token) =>
    token.normalized === target ? replaceOccurrence(text, token.start, token.end - token.start) : text, sentence)
  return `根据这句语境，回忆目标词：${masked}${meaning ? `（释义：${meaning}）` : ''}`
}

function locateInteraction(text: string, interaction: ReaderWordInteraction, word: Word): LocatedInteraction | null {
  const normalizedInteraction = normalizeReaderTextToken(interaction.token)
  if (!normalizedInteraction || !text.trim()) return null
  const tokens = tokenizeWithOffsets(text)
  let token = interaction.occurrenceStart === undefined
    ? undefined
    : tokens.find(candidate => candidate.start === interaction.occurrenceStart && candidate.normalized === normalizedInteraction)

  if (!token && interaction.occurrenceStart === undefined && interaction.contextSentence.trim()) {
    const context = interaction.contextSentence.trim()
    const matches = tokens.filter(candidate => {
      if (candidate.normalized !== normalizedInteraction) return false
      const range = getContextSentenceRangeAt(text, candidate.start)
      return range?.sentence === context
    })
    // Legacy records do not identify an occurrence. Only accept a context with one exact target token.
    if (matches.length !== 1) return null
    token = matches[0]
  }

  if (!token) return null
  const range = getContextSentenceRangeAt(text, token.start)
  if (!range || token.start < range.start || token.end > range.end) return null
  const relativeStart = token.start - range.start
  const displayedAnswer = text.slice(token.start, token.end)
  if (normalizeReaderTextToken(displayedAnswer) !== normalizedInteraction) return null
  return { word, displayedAnswer, sentence: range.sentence, relativeStart }
}

function generatedPrompts(input: ArticleReviewPackInput, savedWordIds: string[]): ArticleReviewPrompt[] {
  const prompts: ArticleReviewPrompt[] = [{ id: `${input.contentId}-understanding`, type: 'comprehension', prompt: '这篇文章最重要的内容是什么？' }]
  // Preserve the previous V1 pack shape when restoring or creating callers that do not
  // have document evidence. The Reader always supplies evidence for new packs.
  if (!input.text || !input.interactions || !input.words) return [...prompts, {
    id: `${input.contentId}-expression`,
    type: 'fill-blank',
    prompt: '从文章中挑一个表达，再用自己的句子完成一次回忆。'
  }]

  const wordsById = new Map(input.words.map(word => [word.id, word]))
  const interactionsByWord = new Map<string, ReaderWordInteraction[]>()
  for (const interaction of input.interactions) {
    if (!interaction.savedToVocabulary || !interaction.wordId || !savedWordIds.includes(interaction.wordId)) continue
    const values = interactionsByWord.get(interaction.wordId) ?? []
    values.push(interaction)
    interactionsByWord.set(interaction.wordId, values)
  }

  const located: LocatedInteraction[] = []
  for (const wordId of savedWordIds) {
    const word = wordsById.get(wordId)
    if (!word) continue
    const match = (interactionsByWord.get(wordId) ?? [])
      .map(interaction => locateInteraction(input.text!, interaction, word))
      .find((candidate): candidate is LocatedInteraction => candidate !== null)
    if (match) located.push(match)
  }

  for (const [index, item] of located.slice(0, 2).entries()) {
    prompts.push({ id: `${input.contentId}-cloze-${item.word.id}-${index}`, type: 'cloze', prompt: replaceOccurrence(item.sentence, item.relativeStart, item.displayedAnswer.length), answer: item.displayedAnswer, wordId: item.word.id, contextSentence: item.sentence, skill: 'context' })
  }

  const recall = located[2]
  if (recall) prompts.push({ id: `${input.contentId}-recall-${recall.word.id}`, type: 'recall', prompt: recallPromptText(recall.sentence, recall.displayedAnswer, recall.word.zh), answer: recall.displayedAnswer, wordId: recall.word.id, contextSentence: recall.sentence, skill: 'recall' })
  return prompts
}

export function createArticleReviewPack(input: ArticleReviewPackInput): ArticleReviewPack {
  const savedWordIds = uniqueWordIds(input.savedWordIds)
  const prompts = input.prompts?.length ? input.prompts : generatedPrompts(input, savedWordIds)
  return { version: 1, contentId: input.contentId, title: input.title, savedWordIds, prompts, completedAt: input.completedAt ?? new Date(0).toISOString(), elapsedSeconds: input.elapsedSeconds, progress: input.progress ?? 100 }
}

export const buildArticleReviewPack = createArticleReviewPack

function isPromptType(value: unknown): value is ArticleReviewPromptType {
  return value === 'comprehension' || value === 'fill-blank' || value === 'cloze' || value === 'recall'
}

function isSkill(value: unknown): value is SkillDimension {
  return value === 'meaning' || value === 'context' || value === 'recall' || value === 'spelling'
}

function isValidPrompt(value: unknown): value is ArticleReviewPrompt {
  if (!value || typeof value !== 'object') return false
  const prompt = value as Partial<ArticleReviewPrompt>
  const keys = Object.keys(prompt)
  if (!keys.every(key => ['id', 'type', 'prompt', 'answer', 'wordId', 'contextSentence', 'skill'].includes(key))) return false
  return typeof prompt.id === 'string' && Boolean(prompt.id.trim()) && isPromptType(prompt.type)
    && typeof prompt.prompt === 'string' && Boolean(prompt.prompt.trim())
    && (prompt.answer === undefined || (typeof prompt.answer === 'string' && Boolean(prompt.answer.trim())))
    && (prompt.wordId === undefined || (typeof prompt.wordId === 'string' && Boolean(prompt.wordId.trim())))
    && (prompt.contextSentence === undefined || (typeof prompt.contextSentence === 'string' && Boolean(prompt.contextSentence.trim())))
    && (prompt.skill === undefined || isSkill(prompt.skill))
}

function isValidCompletedAt(value: unknown) {
  return typeof value === 'string' && Boolean(value.trim()) && Number.isFinite(Date.parse(value))
}

export function isArticleReviewPack(value: unknown): value is ArticleReviewPack {
  if (!value || typeof value !== 'object') return false
  const pack = value as Partial<ArticleReviewPack>
  return pack.version === 1
    && typeof pack.contentId === 'string' && Boolean(pack.contentId.trim())
    && typeof pack.title === 'string' && Boolean(pack.title.trim())
    && Array.isArray(pack.savedWordIds) && pack.savedWordIds.every(id => typeof id === 'string')
    && Array.isArray(pack.prompts) && pack.prompts.length > 0 && pack.prompts.every(isValidPrompt)
    && isValidCompletedAt(pack.completedAt)
    && typeof pack.progress === 'number' && Number.isFinite(pack.progress) && pack.progress >= 0 && pack.progress <= 100
    && (pack.elapsedSeconds === undefined || (typeof pack.elapsedSeconds === 'number' && Number.isFinite(pack.elapsedSeconds) && pack.elapsedSeconds >= 0))
}

/** Creates only queue-compatible context. Inflected display forms safely fall back to ordinary typing. */
export function buildReviewContextByWordId(pack: ArticleReviewPack, words: Word[]): ReviewContextByWordId {
  const wordsById = new Map(words.map(word => [word.id, word]))
  const contexts: ReviewContextByWordId = {}
  for (const prompt of pack.prompts) {
    // Only a deterministic cloze prompt carries a queue-compatible context task.
    // Recall prompts deliberately fall through to the Reader queue's typing/recall default.
    if (prompt.type !== 'cloze' || !prompt.wordId || !prompt.contextSentence) continue
    const word = wordsById.get(prompt.wordId)
    if (!word || contexts[word.id]) continue
    const context = makeContextExercise(prompt.contextSentence, word.en, 'cloze')
    if (context) contexts[word.id] = context
  }
  return contexts
}

export function restoreArticleReviewPack(value: unknown, contentId: string): ArticleReviewPack {
  if (!isArticleReviewPack(value) || value.contentId !== contentId) throw new Error('当前内容没有可恢复的文章复习包。')
  return value
}

export const refreshArticleReviewPack = restoreArticleReviewPack
