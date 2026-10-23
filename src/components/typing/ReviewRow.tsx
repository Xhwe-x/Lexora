import { Volume2 } from 'lucide-react'
import type { CSSProperties } from 'react'
import { getReviewModel } from '../../features/typing/reviewCards'
import { capitalizeSentenceInitial } from '../../lib/text'

type Props = { expected: string; chinese: string; sourceWordId?: string; onPlay?: () => void; displaySentenceInitial?: boolean }

export function ReviewRow({ expected, chinese, sourceWordId, onPlay, displaySentenceInitial = false }: Props) {
  const model = getReviewModel(expected, chinese, sourceWordId)
  if (model.fallback) return <div className="immersiveReviewFallback"><p lang="en">{displaySentenceInitial ? capitalizeSentenceInitial(expected) : expected}</p><p>{model.translation}</p>{onPlay && <button type="button" title="播放发音" aria-label="播放发音" onClick={onPlay}><Volume2 size={17}/></button>}</div>
  let first = true
  return <div className="immersiveReview"><div className="immersiveReviewCards">{model.cards.map(card => <article key={card.key} className="immersiveReviewCard" data-tone={card.tone} style={{ '--review-color': `var(--review-${card.tone})` } as CSSProperties}>
    {(card.role ?? (card.words.length === 1 ? card.words[0]?.pos : undefined)) && <span className="immersiveReviewRole">{card.role ?? card.words[0]?.pos}</span>}
    {card.words.map((word, index) => <div className="immersiveReviewWord" data-tone={word.tone ?? card.tone} key={`${word.text}-${index}`}>
      {word.ipa && <small>{word.ipa}</small>}
      <strong lang="en">{(() => { const text = first ? displaySentenceInitial ? capitalizeSentenceInitial(word.text) : `${word.text.slice(0, 1).toUpperCase()}${word.text.slice(1)}` : word.text; first = false; return text })()}</strong>
      <i aria-hidden="true" />
      {word.zh && <span>{word.zh}</span>}
      {word.pos && <em>{word.pos}</em>}
    </div>)}
  </article>)}</div><p className="immersiveReviewTranslation">{model.translation}{onPlay && <button type="button" title="播放发音" aria-label="播放发音" onClick={onPlay}><Volume2 size={17}/></button>}</p></div>
}
