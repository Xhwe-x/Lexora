export type ReaderTextToken = {
  token: string
  normalized: string
  start: number
  end: number
}

export type ReaderSentenceRange = {
  sentence: string
  start: number
  end: number
}

export function normalizeReaderTextToken(token: string) {
  return token.trim().toLowerCase().replace(/^[^a-z]+|[^a-z'-]+$/g, '')
}

export function tokenizeWithOffsets(text: string): ReaderTextToken[] {
  const tokens: ReaderTextToken[] = []
  const words = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g
  for (const match of text.matchAll(words)) {
    const token = match[0]
    const start = match.index ?? 0
    tokens.push({ token, normalized: normalizeReaderTextToken(token), start, end: start + token.length })
  }
  return tokens
}

export function getContextSentenceRangeAt(text: string, offset: number): ReaderSentenceRange | null {
  if (!Number.isInteger(offset) || offset < 0 || offset >= text.length) return null
  const sentences = /[^.!?]+[.!?]+|[^.!?]+$/g
  for (const match of text.matchAll(sentences)) {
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

export function getContextSentenceAt(text: string, offset: number) {
  return getContextSentenceRangeAt(text, offset)?.sentence ?? ''
}
