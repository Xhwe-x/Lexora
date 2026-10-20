import { STORAGE_KEYS } from '../../lib/storageKeys'
import { getPresetSentenceParts, validateSentenceParts, type SentencePartsRecord, type SentencePartsSource, type SentencePart } from './parts'

export type SentenceReadingStorage = Pick<Storage, 'getItem' | 'setItem'>
export type SentenceReading = Readonly<{
  sentenceParts?: SentencePartsRecord['sentenceParts']
  translation?: string
  source?: SentencePartsSource
  translationEdited?: boolean
  issue?: string
  writeBlocked?: boolean
}>

type CachedReading = Readonly<{ sentence: string; translation?: string; sentenceParts?: SentencePartsRecord['sentenceParts']; source?: SentencePartsSource }>
type ReadingSnapshot = Readonly<{ version: 1; records: readonly CachedReading[] }>
const MAX_RECORDS = 300
const MAX_TEXT = 2000
const blank = (): ReadingSnapshot => ({ version: 1, records: [] })
// User records deliberately use the source text byte-for-byte: a different sentence
// must never inherit an edit or generated analysis from a normalized lookalike.
const keyFor = (value: string) => value
const text = (value: unknown): value is string => typeof value === 'string' && value.length <= MAX_TEXT && value === value.trim()
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype

const own = (value: object, key: string) => Object.hasOwn(value, key)
const copyParts = (parts: readonly SentencePart[]) => parts.map(part => ({ role: part.role, words: part.words.map(word => ({ text: word.text, ipa: word.ipa, zh: word.zh, pos: word.pos })) }))

function parseRecord(value: unknown): CachedReading | null {
  if (!object(value) || !Object.hasOwn(value, 'sentence') || !Object.keys(value).every(key => ['sentence', 'translation', 'sentenceParts', 'source'].includes(key)) || !text(value.sentence) || !value.sentence) return null
  const translation = own(value, 'translation') ? value.translation : undefined
  const sentenceParts = own(value, 'sentenceParts') ? value.sentenceParts : undefined
  const source = own(value, 'source') ? value.source : undefined
  if (translation !== undefined && (!text(translation) || !translation)) return null
  if (sentenceParts === undefined) return translation === undefined || source !== undefined ? null : { sentence: value.sentence, translation: translation as string, sentenceParts: undefined, source: undefined }
  if ((source !== 'preset' && source !== 'local-generator') || !validateSentenceParts(value.sentence, sentenceParts)) return null
  return { sentence: value.sentence, translation: translation as string | undefined, sentenceParts: copyParts(sentenceParts), source }
}

function parseSnapshot(value: unknown): ReadingSnapshot | null {
  if (!object(value) || !Object.hasOwn(value, 'version') || !Object.hasOwn(value, 'records') || value.version !== 1 || !Array.isArray(value.records) || value.records.length > MAX_RECORDS || !Object.keys(value).every(key => key === 'version' || key === 'records')) return null
  const keys = new Set<string>(); const records: CachedReading[] = []
  for (const valueRecord of value.records) {
    const parsed = parseRecord(valueRecord)
    if (!parsed || keys.has(keyFor(parsed.sentence))) return null
    keys.add(keyFor(parsed.sentence)); records.push(parsed)
  }
  return { version: 1, records }
}

function loadSnapshot(storage?: SentenceReadingStorage): { snapshot: ReadingSnapshot; issue?: string; writeBlocked: boolean } {
  let raw: string | null
  try { raw = (storage ?? globalThis.localStorage).getItem(STORAGE_KEYS.sentenceReading) }
  catch { return { snapshot: blank(), issue: '无法读取句子分析记录，已暂停写入。', writeBlocked: true } }
  if (raw === null) return { snapshot: blank(), writeBlocked: false }
  try {
    const parsed = parseSnapshot(JSON.parse(raw))
    return parsed ? { snapshot: parsed, writeBlocked: false } : { snapshot: blank(), issue: '句子分析记录格式无效；原始记录已保留，已暂停写入。', writeBlocked: true }
  } catch { return { snapshot: blank(), issue: '句子分析记录无法读取；原始记录已保留，已暂停写入。', writeBlocked: true } }
}

/** Reads a local override first, then the shipped preset. Neither affects reviewed grammar data. */
export function loadSentenceReading(sentence: string, storage?: SentenceReadingStorage): SentenceReading {
  if (!text(sentence) || !sentence) return { sentenceParts: undefined, translation: undefined, source: undefined, translationEdited: false, issue: '暂时无法分析', writeBlocked: false }
  const loaded = loadSnapshot(storage)
  const stored = loaded.snapshot.records.find(item => keyFor(item.sentence) === keyFor(sentence))
  const preset = getPresetSentenceParts(sentence)
  const translation = stored && own(stored, 'translation') ? stored.translation : undefined
  const storedParts = stored && own(stored, 'sentenceParts') ? stored.sentenceParts : undefined
  const resolvedParts = storedParts ?? preset?.sentenceParts
  return {
    sentenceParts: resolvedParts ? copyParts(resolvedParts) : undefined,
    translation: translation ?? (preset && own(preset, 'translation') ? preset.translation : undefined),
    source: storedParts && stored && own(stored, 'source') ? stored.source : preset?.source,
    translationEdited: translation !== undefined,
    issue: own(loaded, 'issue') ? loaded.issue : undefined,
    writeBlocked: loaded.writeBlocked
  }
}

/** Preserves an existing translation when saving parts and preserves parts when saving a translation. */
export function saveSentenceReading(sentence: string, patch: Readonly<{ sentenceParts?: SentencePartsRecord['sentenceParts']; translation?: string; source?: SentencePartsSource }>, storage?: SentenceReadingStorage): boolean {
  if (!text(sentence) || !sentence || !object(patch) || !Object.keys(patch).every(key => ['sentenceParts', 'translation', 'source'].includes(key))) return false
  const translation = own(patch, 'translation') ? patch.translation : undefined
  const sentenceParts = own(patch, 'sentenceParts') ? patch.sentenceParts : undefined
  const source = own(patch, 'source') ? patch.source : undefined
  if (translation !== undefined && (!text(translation) || !translation)) return false
  if (sentenceParts !== undefined && (!validateSentenceParts(sentence, sentenceParts) || (source !== 'preset' && source !== 'local-generator'))) return false
  if (sentenceParts === undefined && source !== undefined) return false
  const loaded = loadSnapshot(storage)
  if (loaded.writeBlocked) return false
  const prior = loaded.snapshot.records.find(item => keyFor(item.sentence) === keyFor(sentence))
  const next: CachedReading = {
    sentence,
    translation: translation ?? (prior && own(prior, 'translation') ? prior.translation : undefined),
    sentenceParts: sentenceParts ? copyParts(sentenceParts) : prior && own(prior, 'sentenceParts') ? prior.sentenceParts : undefined,
    source: sentenceParts ? source : prior && own(prior, 'source') ? prior.source : undefined
  }
  if (next.translation === undefined && next.sentenceParts === undefined) return false
  const records = [...loaded.snapshot.records.filter(item => keyFor(item.sentence) !== keyFor(sentence)), next]
  if (records.length > MAX_RECORDS) return false
  try { (storage ?? globalThis.localStorage).setItem(STORAGE_KEYS.sentenceReading, JSON.stringify({ version: 1, records })); return true }
  catch { return false }
}
