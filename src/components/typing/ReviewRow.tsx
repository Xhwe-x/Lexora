import { Volume2 } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { Item } from '../../features/typing/types'
import { capitalizeSentenceInitial } from '../../lib/text'

const posTones: readonly [RegExp, string][] = [[/adv|副词/i, 'adverbial'], [/verb|动词/i, 'predicate'], [/adj|形容/i, 'modifier'], [/pronoun|代词/i, 'subject'], [/noun|名词/i, 'object']]
const toneForPos = (pos?: string) => posTones.find(([pattern]) => pattern.test(pos ?? ''))?.[1] ?? 'word'

type Props = { item: Item; onPlay?: () => void; displaySentenceInitial?: boolean }

export function ReviewRow({ item: resolved, onPlay, displaySentenceInitial = false }: Props) {
  const chunks = resolved.chunks ?? []
  if (!chunks.length) return <div className="immersiveReviewFallback"><p lang="en">{displaySentenceInitial ? capitalizeSentenceInitial(resolved.target) : resolved.target}</p><p>{resolved.cue}</p>{onPlay && <button type="button" title="播放发音" aria-label="播放发音" onClick={onPlay}><Volume2 size={17}/></button>}</div>
  return <div className="immersiveReview"><div className="immersiveReviewCards">{chunks.map((chunk, index) => <article key={`${chunk.text}-${index}`} className="immersiveReviewCard" data-tone={toneForPos(chunk.pos)} style={{ '--review-color': `var(--review-${toneForPos(chunk.pos)})` } as CSSProperties}>
    {chunk.pos && <span className="immersiveReviewRole">{chunk.pos}</span>}
    <div className="immersiveReviewWord" data-tone={toneForPos(chunk.pos)}>{chunk.phonetic && <small>{chunk.phonetic}</small>}<strong lang="en">{index === 0 ? capitalizeSentenceInitial(chunk.text) : chunk.text}</strong><i aria-hidden="true" />{chunk.meaning && <span>{chunk.meaning}</span>}{chunk.pos && <em>{chunk.pos}</em>}</div>
  </article>)}</div><p className="immersiveReviewTranslation">{resolved.cue}{onPlay && <button type="button" title="播放发音" aria-label="播放发音" onClick={onPlay}><Volume2 size={17}/></button>}</p></div>
}
