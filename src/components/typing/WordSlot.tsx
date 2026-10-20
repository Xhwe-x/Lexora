import { memo, type CSSProperties } from 'react'

export type WordSlotState = 'todo' | 'active' | 'done' | 'error'
type Props = { target: string; typed: string; state: WordSlotState; hint?: string }

/** A visual slot only. Keyboard input is owned by SentenceTyper's document listener. */
export const WordSlot = memo(function WordSlot({ target, typed, state, hint = '' }: Props) {
  const visible = typed || hint
  return <span className="immersiveWordSlot" data-state={state} style={{ '--n': Math.max(1, Array.from(target).filter(char => !/\p{P}/u.test(char)).length) } as CSSProperties}>
    <span className={typed ? 'immersiveWordSlotTyped' : 'immersiveWordSlotHint'}>{visible}</span>
    <span className="immersiveWordSlotUnderline" aria-hidden="true" />
  </span>
})
