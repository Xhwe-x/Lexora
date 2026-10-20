import { useState } from 'react'
import { getPracticeHints } from '../../features/typing/practiceHints'
import type { SentenceAnalysis } from '../../features/sentences/analysis'
import type { Word } from '../../features/words/types'
import type { AssistKind } from '../../learning/practiceEvidence'

type Props = {
  word: Word
  analysis?: SentenceAnalysis
  disabled?: boolean
  onAssistShown: (assist: AssistKind) => void
  onReveal: () => void
}

/** Progressive, in-flow aids for manual word recall. Aids are recorded only when opened. */
export function PracticeHints({ word, analysis, disabled = false, onAssistShown, onReveal }: Props) {
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState<readonly AssistKind[]>([])
  const hints = getPracticeHints(word, analysis)
  const revealHint = (level: number) => {
    const hint = hints.find(item => item.level === level)
    if (disabled || !hint?.available) return
    if (hint.assist === 'answer') { onReveal(); return }
    if (!shown.includes(hint.assist)) {
      setShown(previous => [...previous, hint.assist])
      onAssistShown(hint.assist)
    }
  }

  return <section className="practiceHints" aria-label="回忆提示">
    <button type="button" className="practiceHintsToggle" disabled={disabled} onClick={() => { if (!disabled) setOpen(value => !value) }} aria-expanded={open}>需要提示</button>
    {open && <ol className="practiceHintsList">
      {hints.map(hint => <li key={hint.level}>
        <button type="button" disabled={disabled || !hint.available} onClick={() => revealHint(hint.level)} aria-describedby={!hint.available ? `practice-hint-${hint.level}-reason` : undefined}>
          <span>L{hint.level} · {hint.label}</span><small>{hint.available ? shown.includes(hint.assist) ? hint.content : '显示提示' : '暂不可用'}</small>
        </button>
        {!hint.available && <p id={`practice-hint-${hint.level}-reason`}>{hint.unavailableReason}</p>}
      </li>)}
    </ol>}
  </section>
}
