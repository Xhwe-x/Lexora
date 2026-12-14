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
export type ReadingSnapshot = Readonly<{ version: 1; records: readonly CachedReading[] }>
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

export function parseReadingSnapshot(value: unknown): ReadingSnapshot | null {
  if (!object(value) || !Object.hasOwn(value, 'version') || !Object.hasOwn(value, 'records') || value.version !== 1 || !Array.isArray(value.records) || value.records.length > MAX_RECORDS || !Object.keys(value).every(key => key === 'version' || key === 'records')) return null
  const keys = new Set<string>(); const records: CachedReading[] = []
  for (const valueRecord of value.records) {
    const parsed = parseRecord(valueRecord)
    if (!parsed || keys.has(keyFor(parsed.sentence))) return null
    keys.add(keyFor(parsed.sentence)); records.push(parsed)
  }
  return { version: 1, records }
}

function loadSnapshot(storage?: SentenceReadingStorage): { snapshot: ReadingSnapshot; issue?: string; writeBlocked: boolean; unavailable?: boolean } {
  let raw: string | null
  try { raw = (storage ?? globalThis.localStorage).getItem(STORAGE_KEYS.sentenceReading) }
  catch { return { snapshot: blank(), unavailable: true, issue: '无法读取句子分析记录，已暂停写入。', writeBlocked: true } }
  if (raw === null) return { snapshot: blank(), writeBlocked: false }
  try {
    const parsed = parseReadingSnapshot(JSON.parse(raw))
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

export type ReadingSaveResult = { ok: true } | { ok: false; code: 'quota' | 'limit' | 'conflict' | 'invalid' | 'unavailable'; message: string }
const invalid = (): ReadingSaveResult => ({ ok: false, code: 'invalid', message: '句子记录格式无效。翻译不能为空，且最多 2000 字符。' })

/** Preserves an existing translation when saving parts and preserves parts when saving a translation. */
export function saveSentenceReading(sentence: string, patch: Readonly<{ sentenceParts?: SentencePartsRecord['sentenceParts']; translation?: string; source?: SentencePartsSource }>, storage?: SentenceReadingStorage, expected?: SentenceReading): ReadingSaveResult {
  if (!text(sentence) || !sentence || !object(patch) || !Object.keys(patch).every(key => ['sentenceParts', 'translation', 'source'].includes(key))) return invalid()
  const translation = own(patch, 'translation') ? patch.translation : undefined
  const sentenceParts = own(patch, 'sentenceParts') ? patch.sentenceParts : undefined
  const source = own(patch, 'source') ? patch.source : undefined
  if (translation !== undefined && (!text(translation) || !translation)) return invalid()
  if (sentenceParts !== undefined && (!validateSentenceParts(sentence, sentenceParts) || (source !== 'preset' && source !== 'local-generator'))) return invalid()
  if (sentenceParts === undefined && source !== undefined) return invalid()
  const loaded = loadSnapshot(storage)
  if (loaded.writeBlocked) return { ok: false, code: loaded.unavailable ? 'unavailable' : 'invalid', message: loaded.issue! }
  const prior = loaded.snapshot.records.find(item => keyFor(item.sentence) === keyFor(sentence))
  // Compare the edited sentence only: edits to unrelated sentences are safe to retain.
  if (expected) {
    const preset = getPresetSentenceParts(sentence)
    if (expected.translationEdited !== (prior?.translation !== undefined)
      || expected.translation !== (prior?.translation ?? preset?.translation)
      || expected.source !== (prior?.source ?? preset?.source)
      || JSON.stringify(expected.sentenceParts) !== JSON.stringify(prior?.sentenceParts ?? preset?.sentenceParts)) {
      return { ok: false, code: 'conflict', message: '这句的记录已在其他页面更改，请重新打开后再编辑。' }
    }
  }
  const next: CachedReading = {
    sentence,
    translation: translation ?? (prior && own(prior, 'translation') ? prior.translation : undefined),
    sentenceParts: sentenceParts ? copyParts(sentenceParts) : prior && own(prior, 'sentenceParts') ? prior.sentenceParts : undefined,
    source: sentenceParts ? source : prior && own(prior, 'source') ? prior.source : undefined
  }
  if (next.translation === undefined && next.sentenceParts === undefined) return invalid()
  const records = [...loaded.snapshot.records.filter(item => keyFor(item.sentence) !== keyFor(sentence)), next]
  if (records.length > MAX_RECORDS) return { ok: false, code: 'limit', message: '句子阅读记录已达 300 条上限。' }
  try { (storage ?? globalThis.localStorage).setItem(STORAGE_KEYS.sentenceReading, JSON.stringify({ version: 1, records })); return { ok: true } }
  catch (error) {
    const problem = error as { name?: unknown; message?: unknown } | null
    return /quota/i.test(String(problem?.name ?? '') + ' ' + String(problem?.message ?? ''))
      ? { ok: false, code: 'quota', message: '本地存储空间已满，请先备份并释放空间。' }
      : { ok: false, code: 'unavailable', message: '浏览器未能写入句子阅读记录，请检查存储权限。' }
  }
}
