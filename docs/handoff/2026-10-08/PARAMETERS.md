# Lexora technical handoff — 2026-10-08

## Confirmed stack

- Runtime: React 19.2.8 and React DOM 19.2.8 (lockfile-resolved).
- Language/build: TypeScript 5.7.3; Vite 6.4.3; `@vitejs/plugin-react` 4.3.4.
- Styling: Tailwind CSS 4.3.3 with `@tailwindcss/vite` 4.3.3. `src/styles/tailwind.css` imports Tailwind's `theme.css` and `utilities.css`, but not `preflight.css`; project CSS supplies its own base rules.
- Entry point: `src/main.tsx:1-6` imports `src/styles/index.css`, which determines stylesheet order.
- Data: the 76 exported vocabulary records are generated in `src/data/words.ts:1-157`; the portable data export is `words-76.json`. It intentionally preserves source keys: `en` = English word, `zh` = Chinese meaning, and `exampleZh` = Chinese example. It also preserves the optional source fields.

## File / line map

| Concern | Source location | Confirmed behavior |
| --- | --- | --- |
| App shell and route class | `src/App.tsx:369-374` | Home adds `.appShell--home`; its `<main>` has `.mainArea`. |
| Style import order | `src/styles/index.css:1-13` | `shell.css`, then `typing.css`, then `home.css`, then `glass.css`. |
| General shell | `src/styles/shell.css:1, 28, 374, 392` | Grid app shell; general main-area maximum 1240px and later V1 padding. |
| Home shell override | `src/styles/shell.css:4` | Active Home override removes the main-area max-width. `home-glass.css:30` is not imported by `src/styles/index.css`, therefore its 1400px rule is inactive. |
| Home practice content | `src/styles/home.css:2-4, 37` | `.typingHome` is left-aligned, width `min(100%, 780px)`; it becomes 100% at <=620px. |
| Word exercise/surface layout | `src/styles/typing.css:19-24, 84, 94, 98` | Exercise is max 720px; typing surface is max 640px with responsive/compact overrides. |
| Exercise UI | `src/components/exercise/TypingExercise.tsx:1-14` | Chinese prompt, contextual hint, optional part of speech, and word typing surface. |
| Typing surface UI | `src/components/typing/TypingSurface.tsx:1-48` | Word slots, IME-safe submit, audio callbacks, full/guided sentence input modes. |
| Scheduler | `src/features/words/scheduler.ts:177-215` | Fixed SRS intervals and source-aware rating behavior. |
| Rating call site | `src/App.tsx:138-144` | Manual practice is passed as `practice`; retries as `retry`; scheduling-relevant session items as `scheduled-review`. |
| Reader / Review layout | `src/App.tsx:369-373`, `src/styles/shell.css:28` | These non-Home pages use the shared `.mainArea` max width of 1240px; no fixed 1700px claim is supported. |

## Effective container CSS (cascade, not a single fictional block)

The following declarations apply at different cascade points; later/more-specific declarations win when selectors and media conditions match.

```css
/* src/styles/shell.css:1 */
.appShell {
  min-width: 0;
  min-height: 100vh;
  display: grid;
  grid-template-columns: 216px minmax(0, 1fr);
}

/* src/styles/shell.css:28, then 374 */
.mainArea {
  min-width: 0;
  max-width: 1240px;
  width: 100%;
  margin: 0 auto;
  padding: 44px 52px 84px;
}
.appShell { grid-template-columns: 244px minmax(0, 1fr); padding: 14px; gap: 14px; }
.mainArea { padding: 36px 44px 76px; }

/* src/styles/shell.css:4 — specificity 0,2,0 */
.appShell--home .mainArea { min-width: 0; width: 100%; max-width: none; }

/* src/styles/home.css:2-3 */
.appShell--home { background: transparent; }
.typingHome {
  width: min(100%, 780px);
  margin: 0;
  padding: 0;
  color: var(--ink);
  background: transparent;
}

/* src/styles/typing.css:19,24 */
.typingExercise { width: min(100%, 720px); margin: auto; text-align: center; }
.typingSurface { width: min(100%, 640px); margin: 28px auto 0; padding: 20px; border-radius: 26px; }
```

At <=620px, `.typingHome { width: 100%; }`; `.typingSurface` has 16px padding. The compact typing root reduces the surface margin/padding to 12px; <=320px uses 14px padding. The ordinary `.mainArea` 1240px cap therefore does not control Home: its active max-width is `none`, while the inner practice content remains 780px and left aligned. Browser evidence supplied by the primary audit measured a 2274px Home main area at 2560px viewport width, with 36px/44px/76px effective padding. `home-glass.css` contains a 1400px rule but is not imported, so it is not runtime CSS.

## SRS mapping: 6c257d9 audit baseline and current manual-practice guard

The table below records the `6c257d9` audit baseline, not the latest manual-practice policy. In the current working tree, `src/App.tsx` explicitly skips `rateWord` for a manual session's core attempt and manual retry. Therefore manual correct and incorrect attempts leave `WordProgress` unchanged; the scheduler itself and all non-manual scheduling paths are unchanged.

| Event/source | Correct answer | Incorrect answer |
| --- | --- | --- |
| `practice` (manual typing; 6c257d9 baseline) | Returns the prior progress object unchanged: no count, streak, status, or due-date update. | Records failure; sets learning status, zero streak, next review in 10 minutes. |
| `retry` (6c257d9 baseline) | Correct streak becomes exactly 1; schedules 10 minutes. | Zero streak; schedules 10 minutes. |
| `scheduled-review` | Increments streak; schedules 10 minutes, 1d, 3d, 7d, 14d, then 30d (capped). At streak >=4, status is `known`. | Zero streak; schedules 10 minutes and sets `learning`. |

A prior `known` item without `correctStreak` is treated as having a previous streak of 4. In the 6c257d9 baseline, the code increments cumulative `correct`/`wrong` counters for every call except successful manual practice. The current manual guard bypasses that rating call for both outcomes of manual practice and manual retries, while keeping history and in-session retry behavior.

The Review route can include a manual `reviewReason`; this is a presentation/session reason, not a separate persisted SRS model. A zero `completedCore` count while correct feedback is pending remains valid state and should not be deleted.

## Missing assistance interface and current sound parameters

- `ReviewEvent` currently records `id`, `wordId`, `at`, `source`, optional `reviewReason`, `exerciseType`, optional `skill`, `result: 'pass' | 'fail'`, and `attempt`, with a 500-event cap. It does not record hint level, answer reveal, or independent success. `rateWord` has no weighting or hint parameter. Assistance mapping is therefore proposed work, not current functionality.
- Defaults: sound enabled, volume `0.32`, full-sentence input. These UI preferences use `lexora.practice.ui.v1` and are separate from SRS.
- Sounds are local Web Audio synthesis: key = 310Hz triangle / 25ms; backspace = 170Hz triangle / 35ms; success = 620→860Hz sine / 110ms; mismatch = 220Hz triangle / 90ms. Default peak gain is `0.32 * 0.12 = 0.0384`. Quietness is a possible explanation, not a verified listening result.
- Browser speech synthesis is separate from keyboard sound. The upper speaker currently toggles keyboard sound; word exercise feedback does not currently expose a pronunciation control.
- ECDICT is not integrated into these 76 records. Its upstream [LICENSE](https://github.com/skywind3000/ECDICT/blob/master/LICENSE) declares MIT, and its [README](https://github.com/skywind3000/ECDICT) documents candidate dictionary fields, exam tags, and inflection data. The README also describes aggregated and scraped sources: repository licensing alone does not establish the rights of every underlying data source. Full-sentence translation and syntactic roles cannot be assumed from dictionary fields.

## Current component snippets

### `TypingExercise.tsx`

```tsx
import type { Word } from '../../features/words/types'
import { TypingSurface } from '../typing/TypingSurface'
import { stripTrailingChineseFullStops } from '../../lib/text'

export function TypingExercise({ word, value, disabled, onChange, onSubmit, onSound }: { word: Word; value: string; disabled?: boolean; onChange: (value: string) => void; onSubmit: () => void; onSound?: (sound: 'key' | 'backspace') => void }) {
  return <section className="typingExercise">
    <div className="exerciseKicker">主动回忆</div>
    <p className="exerciseInstruction">输入单词。英文答案会在提交后显示。</p>
    <h1 className="exercisePrompt">{word.zh}</h1>
    {word.exampleZh && <p className="typingHint">语境：{stripTrailingChineseFullStops(word.exampleZh)}</p>}
    {word.meanings?.[0]?.partOfSpeech && <p className="typingHint">目标词性：{word.meanings[0].partOfSpeech}</p>}
    <TypingSurface value={value} expected={word.en} disabled={disabled} label="输入英文单词" placeholder="输入英文单词" onChange={onChange} onSubmit={onSubmit} onSound={onSound}/>
  </section>
}
```

### `TypingSurface.tsx`

```tsx
import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from 'react'
import { Button } from '../ui/button'
import { GuidedSentenceInput } from './GuidedSentenceInput'
import { prepareTypingSounds } from './typingSounds'

type TypingSurfaceProps = { value: string; expected: string; disabled?: boolean; label: string; placeholder?: string; mode?: 'word' | 'sentence'; sentenceInputMode?: 'full' | 'guided'; onChange: (value: string) => void; onSubmit: () => void; onSound?: (sound: 'key' | 'backspace') => void }

export function TypingSurface({ value, expected, disabled = false, label, placeholder, mode = 'word', sentenceInputMode = 'full', onChange, onSubmit, onSound }: TypingSurfaceProps) {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const [composing, setComposing] = useState(false)
  const composingRef = useRef(false)
  const lastSoundAt = useRef(0)
  useEffect(() => { if (!disabled) inputRef.current?.focus() }, [disabled, expected])
  let characterIndex = 0
  const words = expected.split(' ')
  const setComposition = (next: boolean) => { composingRef.current = next; setComposing(next) }
  const submit = () => { if (!composingRef.current && value.trim() && !disabled) { prepareTypingSounds(); onSubmit() } }
  const playKeySound = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || composing || event.key === 'Process' || event.ctrlKey || event.metaKey || event.altKey) return
    const sound = event.key === 'Backspace' ? 'backspace' : event.key.length === 1 ? 'key' : undefined
    if (!sound || (event.repeat && Date.now() - lastSoundAt.current < 72)) return
    lastSoundAt.current = Date.now()
    onSound?.(sound)
  }
  return <form hidden={disabled} className={`glass typingSurface typingSurface-${mode}`} onSubmit={event => {
    event.preventDefault()
    submit()
  }}>
    {mode === 'word' && <div className="typingSlots" aria-hidden="true">
      {words.map((word, wordIndex) => {
        const start = characterIndex
        characterIndex += word.length + 1
        return <span className="typingSlotWord" key={`${word}-${wordIndex}`}>{word.split('').map((letter, index) => {
          const typed = value[start + index] ?? ''
          return <span className={`typingSlot${typed ? ' isFilled' : ''}`} key={`${index}-${typed}`}>{typed}</span>
        })}</span>
      })}
    </div>}
    {!(mode === 'sentence' && sentenceInputMode === 'guided') && <label className="srOnly" htmlFor="typing-surface-input">{label}</label>}
    {mode === 'sentence'
      ? sentenceInputMode === 'guided'
        ? <GuidedSentenceInput value={value} expected={expected} disabled={disabled} label={label} onChange={onChange} onSubmit={submit} onComposingChange={setComposition} onSound={onSound}/>
        : <textarea id="typing-surface-input" ref={inputRef as RefObject<HTMLTextAreaElement>} className="typingSurfaceInput typingSurfaceTextarea" value={value} disabled={disabled} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => onChange(event.target.value)} onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => { playKeySound(event); if (event.key === 'Enter' && !event.nativeEvent.isComposing && !composing) { event.preventDefault(); submit() } }} onCompositionStart={() => setComposition(true)} onCompositionEnd={() => setComposition(false)} placeholder={placeholder} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en" rows={2}/>
      : <input id="typing-surface-input" ref={inputRef as RefObject<HTMLInputElement>} className="typingSurfaceInput" value={value} disabled={disabled} onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)} onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => { playKeySound(event); if (event.key === 'Enter' && (event.nativeEvent.isComposing || composing)) event.preventDefault() }} onCompositionStart={() => setComposition(true)} onCompositionEnd={() => setComposition(false)} placeholder={placeholder} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en"/>}
    {!disabled && <><Button type="submit" className="typingSubmit" disabled={!value.trim()} aria-keyshortcuts="Enter">检查答案 <kbd>Enter</kbd></Button>
    <p className="typingKeyboardHelp">按 Enter 检查答案</p></>}
  </form>
}
```

### Scheduler interval/rating excerpt

```ts
const REVIEW_INTERVALS_MS = [
  10 * 60 * 1000,
  24 * 60 * 60 * 1000,
  3 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
  14 * 24 * 60 * 60 * 1000,
  30 * 24 * 60 * 60 * 1000
]

export function rateWord(
  progress: WordProgress | undefined,
  correct: boolean,
  now = new Date(),
  source: WordSessionSource = 'scheduled-review'
): WordProgress {
  const base = progress ?? { status: 'new', correct: 0, wrong: 0 }
  if (source === 'practice' && correct) return base
  const correctCount = base.correct + (correct ? 1 : 0)
  const wrongCount = base.wrong + (correct ? 0 : 1)
  const previousStreak = base.correctStreak ?? (base.status === 'known' ? 4 : Math.min(base.correct, 3))
  const correctStreak = source === 'retry' && correct ? 1 : correct ? previousStreak + 1 : 0
  const status: WordProgress['status'] = correct && correctStreak >= 4 ? 'known' : 'learning'
  const interval = source === 'retry'
    ? REVIEW_INTERVALS_MS[0]
    : correct
    ? REVIEW_INTERVALS_MS[Math.min(Math.max(correctStreak - 1, 0), REVIEW_INTERVALS_MS.length - 1)]
    : REVIEW_INTERVALS_MS[0]
  const next = new Date(now.getTime() + interval)

  return {
    ...base,
    status,
    correct: correctCount,
    wrong: wrongCount,
    correctStreak,
    lastReviewedAt: now.toISOString(),
    nextReviewAt: next.toISOString()
  }
}

export default getDailyNewWordsForProfile
```

