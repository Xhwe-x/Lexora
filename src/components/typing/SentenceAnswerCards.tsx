import type { ReactNode } from 'react'
import { getReviewedAnalysis, SENTENCE_ROLE_LABELS, type SentenceAnalysis } from '../../features/sentences/analysis'
import { SENTENCE_PART_ROLES, type SentencePart } from '../../features/sentences/parts'
import { capitalizeSentenceInitial } from '../../lib/text'

function highlightWord(sentence: string, word?: string) {
  if (!word) return sentence
  const pieces: ReactNode[] = []
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const matcher = new RegExp(`(^|[^A-Za-z])(${escaped})(?=$|[^A-Za-z])`, 'ig')
  let cursor = 0
  for (const match of sentence.matchAll(matcher)) {
    const prefix = match[1] ?? ''
    const start = match.index! + prefix.length
    if (start > cursor) pieces.push(sentence.slice(cursor, start))
    pieces.push(<mark key={`${start}-${match[2]}`}>{match[2]}</mark>)
    cursor = start + match[2].length
  }
  if (cursor < sentence.length) pieces.push(sentence.slice(cursor))
  return pieces.length ? pieces : sentence
}

export function SentenceAnswerCards({ sentence, chinese, analysis, parts, source, highlightWord: wordToHighlight, displaySentenceInitial = false }: { sentence: string; chinese?: string; analysis?: SentenceAnalysis; parts?: readonly SentencePart[]; source?: string; highlightWord?: string; displaySentenceInitial?: boolean }) {
  const displaySentence = displaySentenceInitial ? capitalizeSentenceInitial(sentence) : sentence
  let initialPending = displaySentenceInitial
  const displayPartWord = (text: string) => { const display = initialPending ? capitalizeSentenceInitial(text) : text; initialPending = false; return display }
  if (parts?.length) return <section className="sentenceAnswerCards sentencePartsCards" aria-label="参考表达">
    {parts.map((part, index) => <div className={`sentenceAnswerCard sentencePartCard role-part-${SENTENCE_PART_ROLES.indexOf(part.role)}`} key={`${part.role}-${index}`}><small>{part.role}</small><div className="sentencePartWords">{part.words.map((word, wordIndex) => <span className="sentencePartWord" key={`${word.text}-${wordIndex}`}>{word.ipa && <i>{word.ipa}</i>}<b lang="en">{highlightWord(displayPartWord(word.text), wordToHighlight)}</b>{word.zh && <em>{word.zh}</em>}{word.pos && <small>{word.pos}</small>}</span>)}</div></div>)}
    {chinese && <p>{chinese}</p>}{source && <small className="sentencePartsSource">{source === 'local-generator' ? '本地规则参考' : '参考拆分'}</small>}</section>
  const reviewed = getReviewedAnalysis(analysis, sentence)
  if (!reviewed) return <section className="sentenceAnswerCards" aria-label="参考表达"><div className="sentenceAnswerCard"><b lang="en">{highlightWord(displaySentence, wordToHighlight)}</b></div>{chinese && <p>{chinese}</p>}</section>
  return <section className="sentenceAnswerCards" aria-label="参考表达">{reviewed.spans.map(span => <div className={`sentenceAnswerCard role-${span.kind}`} key={span.id}><small>{SENTENCE_ROLE_LABELS[span.kind]}</small><b lang="en">{highlightWord(displaySentence.slice(span.start, span.end), wordToHighlight)}</b>{span.meaning && <span>{span.meaning}</span>}</div>)}{chinese && <p>{chinese}</p>}</section>
}
