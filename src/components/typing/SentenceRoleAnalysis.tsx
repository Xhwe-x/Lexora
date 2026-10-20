import { SENTENCE_ROLE_LABELS, getReviewedAnalysis, type SentenceAnalysis } from '../../features/sentences/analysis'
import { SentenceReadingPanel } from './SentenceReadingPanel'

type Props = {
  analysis: SentenceAnalysis | undefined
  expectedSentence: string
  onSpeak?: (text: string) => void
}

/** Renders grammar roles only after the shared human-review and span validation gate passes. */
export function SentenceRoleAnalysis({ analysis, expectedSentence, onSpeak }: Props) {
  const reviewed = getReviewedAnalysis(analysis, expectedSentence)

  if (!reviewed) return <SentenceReadingPanel key={expectedSentence} sentence={expectedSentence}/>

  return <ol className="sentenceAnalysis">
    {reviewed.spans.map(span => {
      const text = reviewed.sentence.slice(span.start, span.end)
      const content = <><b lang="en">{text}</b><span>{SENTENCE_ROLE_LABELS[span.kind]}</span>{span.meaning && <em>{span.meaning}</em>}</>
      return <li key={span.id}>{onSpeak ? <button type="button" className={`analysisRole role-${span.kind}`} onClick={() => onSpeak(text)}>{content}</button> : content}</li>
    })}
  </ol>
}
