import { expect, test } from 'vitest'
import { words } from '../../data/words'
import { sentenceLessons } from './data'
import {
  SENTENCE_PART_ROLES,
  generateSentenceParts,
  getPresetSentenceParts,
  presetSentencePartsCount,
  validateSentenceParts
} from './parts'

const canonicalSentences = [
  ...words.map(word => ({ sentence: word.example, translation: word.exampleZh })),
  ...sentenceLessons.map(lesson => ({ sentence: lesson.en, translation: lesson.cn }))
]

function tokens(sentence: string) {
  return sentence.trim().replace(/\s+/g, ' ').split(' ')
}

test('every canonical word example and sentence lesson has exact validated preset card data', () => {
  expect(canonicalSentences).toHaveLength(82)
  expect(presetSentencePartsCount).toBe(canonicalSentences.length)

  for (const expected of canonicalSentences) {
    const preset = getPresetSentenceParts(expected.sentence)
    expect(preset).toEqual(expect.objectContaining({ sentence: expected.sentence, translation: expected.translation, source: 'preset' }))
    expect(preset && validateSentenceParts(expected.sentence, preset.sentenceParts)).toBe(true)

    const groups = preset?.sentenceParts ?? []
    expect(groups.length).toBeGreaterThan(0)
    expect(groups.every(group => SENTENCE_PART_ROLES.includes(group.role))).toBe(true)
    expect(groups.flatMap(group => group.words.map(word => word.text))).toEqual(tokens(expected.sentence))
    for (const group of groups) {
      expect(Object.keys(group).sort()).toEqual(['role', 'words'])
      for (const word of group.words) {
        expect(Object.keys(word).sort()).toEqual(['ipa', 'pos', 'text', 'zh'])
        expect(typeof word.text).toBe('string')
        expect(typeof word.ipa).toBe('string')
        expect(typeof word.zh).toBe('string')
        expect(typeof word.pos).toBe('string')
      }
    }
  }
})

test('preset cards keep unavailable lexical metadata as explicit empty strings', () => {
  const unknownMetadata = canonicalSentences.flatMap(expected => getPresetSentenceParts(expected.sentence)?.sentenceParts ?? [])
    .flatMap(group => group.words)
    .filter(word => word.ipa === '' || word.zh === '' || word.pos === '')

  expect(unknownMetadata.length).toBeGreaterThan(0)
  expect(unknownMetadata.every(word => [word.ipa, word.zh, word.pos].every(value => typeof value === 'string'))).toBe(true)
})

test('the generator accepts supported simple patterns with complete word metadata', () => {
  const supported = [
    { sentence: 'I like tea.', roles: ['主语', '谓语', '宾语'] },
    { sentence: 'She reads a book.', roles: ['主语', '谓语', '宾语'] },
    { sentence: 'They read a book', roles: ['主语', '谓语', '宾语'] },
    { sentence: 'Give me a book.', roles: ['谓语', '间接宾语', '宾语'] }
  ] as const

  for (const expected of supported) {
    const generated = generateSentenceParts(expected.sentence)
    expect(generated).toMatchObject({ ok: true, record: { sentence: expected.sentence, source: 'local-generator' } })
    if (!generated.ok) continue
    expect(generated.record.sentenceParts.map(group => group.role)).toEqual(expected.roles)
    expect(generated.record.sentenceParts.flatMap(group => group.words.map(word => word.text))).toEqual(tokens(expected.sentence))
    expect(generated.record).not.toHaveProperty('reviewed')
    for (const word of generated.record.sentenceParts.flatMap(group => group.words)) {
      expect([word.text, word.ipa, word.zh, word.pos].every(value => typeof value === 'string' && value.length > 0)).toBe(true)
    }
  }
})

test('the generator rejects agreement errors, unknown verbs, negation, and questions explicitly', () => {
  for (const sentence of ['She read a book.', 'I dance tea.', 'I do not study.', 'Can you read a book?']) {
    expect(generateSentenceParts(sentence)).toEqual({ ok: false, reason: 'unsupported' })
  }
})

test('sentence-part validation rejects reordered, case-shifted, whitespace-bearing, and extra data', () => {
  const sentence = 'Practice improves your ability to speak.'
  const base = getPresetSentenceParts(sentence)!.sentenceParts

  const reordered = [base[1], base[0], ...base.slice(2)]
  expect(validateSentenceParts(sentence, reordered)).toBe(false)

  const caseShifted = base.map((group, groupIndex) => groupIndex === 0
    ? { ...group, words: group.words.map((word, wordIndex) => wordIndex === 0 ? { ...word, text: word.text.toLowerCase() } : word) }
    : group)
  expect(validateSentenceParts(sentence, caseShifted)).toBe(false)

  const whitespaceBearing = base.map((group, groupIndex) => groupIndex === 0
    ? { ...group, words: group.words.map((word, wordIndex) => wordIndex === 0 ? { ...word, text: `${word.text} extra` } : word) }
    : group)
  expect(validateSentenceParts(sentence, whitespaceBearing)).toBe(false)

  expect(validateSentenceParts(sentence, [{ ...base[0], extra: true }])).toBe(false)
  expect(validateSentenceParts(sentence, [{ ...base[0], words: [{ ...base[0].words[0], extra: true }] }])).toBe(false)
})

test('sentence-part validation rejects inherited, null-prototype, null, and out-of-bounds records', () => {
  const sentence = 'I study English every day.'
  const base = getPresetSentenceParts(sentence)!.sentenceParts
  const inherited = Object.create({ role: base[0].role }) as { words: typeof base[number]['words'] }
  inherited.words = base[0].words
  const nullPrototype = Object.create(null) as Record<string, unknown>
  nullPrototype.role = base[0].role
  nullPrototype.words = base[0].words

  expect(validateSentenceParts(sentence, [inherited])).toBe(false)
  expect(validateSentenceParts(sentence, [nullPrototype])).toBe(false)
  expect(validateSentenceParts(sentence, null)).toBe(false)
  expect(validateSentenceParts('a'.repeat(2001), base)).toBe(false)

  const tooManyWords = Array.from({ length: 81 }, (_, index) => ({ text: `w${index}`, ipa: '', zh: '', pos: '' }))
  expect(validateSentenceParts(tooManyWords.map(word => word.text).join(' '), [{ role: '主语', words: tooManyWords }])).toBe(false)

  const oversizedMetadata = [{ ...base[0], words: base[0].words.map(word => ({ ...word, zh: 'x'.repeat(201) })) }]
  expect(validateSentenceParts(sentence, oversizedMetadata)).toBe(false)
})
