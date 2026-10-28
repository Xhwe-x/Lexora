import { loadSentenceReading } from '../sentences/reading'
import type { SentencePartWord } from '../sentences/parts'
import { words } from '../../data/words'
import type { Chunk, Item } from './types'

export type ReviewCardWord = SentencePartWord & { tone?: string }
export type ReviewCard = { key: string; role?: string; words: readonly ReviewCardWord[]; tone: string }
export type ReviewModel = { cards: readonly ReviewCard[]; translation: string; fallback: boolean }

const tones: Record<string, string> = { 主语: 'subject', 谓语: 'predicate', 宾语: 'object', 间接宾语: 'indirect', 表语: 'complement', 定语: 'modifier', 状语: 'adverbial', 补语: 'complement' }
const posTones: ReadonlyArray<[RegExp, string]> = [[/adv|副词/i, 'adverbial'], [/verb|动词/i, 'predicate'], [/adj|形容/i, 'modifier'], [/pronoun|代词/i, 'subject'], [/noun|名词/i, 'object']]
function toneForPos(pos?: string) { return posTones.find(([pattern]) => pattern.test(pos ?? ''))?.[1] ?? 'word' }

/** Builds ephemeral cards from existing local or preset metadata only; it never writes or guesses token data. */
export function getReviewModel(expected: string, chinese: string, sourceWordId?: string): ReviewModel {
  const reading = loadSentenceReading(expected)
  if (reading.sentenceParts?.length) {
    return {
      translation: reading.translation ?? chinese,
      fallback: false,
      cards: reading.sentenceParts.map((part, index) => ({ key: `${part.role}-${index}`, role: part.role, words: part.words.map(word => ({ ...word, tone: word.pos ? toneForPos(word.pos) : undefined })), tone: tones[part.role] ?? 'word' }))
    }
  }
  const normalized = expected.trim().toLowerCase()
  const linked = sourceWordId ? words.find(word => word.id === sourceWordId) : undefined
  const source = linked?.en.toLowerCase() === normalized ? linked : words.find(word => word.en.toLowerCase() === normalized)
  if (!/\s/u.test(expected.trim()) && (chinese || source)) {
    const pos = source?.meanings?.[0]?.partOfSpeech ?? ''
    return { translation: chinese || source?.zh || '', fallback: false, cards: [{ key: source?.id ?? expected, tone: 'word', words: [{ text: expected, ipa: '', zh: chinese || source?.zh || '', pos, tone: pos ? toneForPos(pos) : undefined }] }] }
  }
  return { translation: chinese, fallback: true, cards: [] }
}

/**
 * Converts only locally available review metadata into the new typing item.
 * Target slots remain derived from `target`; chunks are presentation-only.
 */
export function toTypingItem(id: string, target: string, cue: string, sourceWordId?: string, storedChunks?: readonly Chunk[]): Item {
  const model = getReviewModel(target, cue, sourceWordId)
  const chunks: Chunk[] = []
  if (!model.fallback) {
    for (const card of model.cards) {
      if (card.words.length === 1) {
        const word = card.words[0]
        if (!word) continue
        chunks.push({
          text: word.text,
          kind: 'word',
          ...(word.pos ? { pos: word.pos } : {}),
          ...(word.ipa ? { phonetic: word.ipa } : {}),
          ...(word.zh ? { meaning: word.zh } : {})
        })
      } else if (card.words.length > 1) {
        // Preserve component metadata literally, not as an inferred phrase pronunciation.
        // An incomplete row is omitted rather than assigning one word's data to the group.
        const row = (field: 'ipa' | 'pos' | 'zh') => card.words.every(word => Boolean(word[field])) ? card.words.map(word => word[field]).join(' · ') : undefined
        const phonetic = row('ipa'), pos = row('pos'), meaning = row('zh')
        chunks.push({ text: card.words.map(word => word.text).join(' '), kind: 'phrase', ...(phonetic ? { phonetic } : {}), ...(pos ? { pos } : {}), ...(meaning ? { meaning } : {}) })
      }
    }
  }
  return { id, cue: model.translation, target, ...(storedChunks?.length ? { chunks: storedChunks } : chunks.length ? { chunks } : {}) }
}

