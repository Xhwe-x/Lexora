import { useEffect, useImperativeHandle, useMemo, useRef, useState, type CompositionEvent, type CSSProperties, type Ref } from 'react'
import { mergeUsedAssists, type AssistKind } from '../../learning/practiceEvidence'
import { applyImmersiveText, createImmersiveTypingState, immersiveSubmittedAnswer, splitImmersiveWords, type ImmersiveTypingState } from '../../features/typing/immersiveTyping'
import { DEFAULT_IMMERSIVE_PREFERENCES, type ImmersivePreferences } from '../../features/typing/immersivePreferences'
import { getTypingKeySound } from './typingKeySound'
import type { TypingSound } from './typingSounds'
import { ReviewRow } from './ReviewRow'
import { WordSlot, type WordSlotState } from './WordSlot'
import { useTyper } from './useTyper'
import { useImmersivePracticeController } from './ImmersivePracticeContext'
import { typingShortcutAction } from './typingShortcutBindings'
import { capitalizeSentenceInitial } from '../../lib/text'
import type { Item } from '../../features/typing/types'

export type ImmersiveAttemptMeta = { answer: string; elapsedMs: number; errors: number; typedCount: number; assists: readonly AssistKind[]; independent: boolean; revealed: boolean; currentWordIndex: number }
export type ImmersiveTyperActions = { focus: () => void; reveal: () => void; check: () => boolean; reset: () => void; status: () => 'incomplete' | 'ready' | 'submitted' | 'save-failed'; keyDown: (event: globalThis.KeyboardEvent) => void }

type Props = {
  value: string; item: Item; disabled?: boolean; inputError?: string; usedAssists: readonly AssistKind[]
  onChange: (value: string) => void; onSubmit: (finalValue: string) => void | boolean; onReveal: (finalValue?: string) => void
  onAssistShown: (assist: AssistKind) => void; onSound?: (sound: TypingSound) => void
  helpers: { length: boolean; firstLetter: boolean; liveColor: boolean }; label?: string; inputId?: string; itemKey?: string
  punctuationOptional?: boolean; submitDisabled?: boolean; preferences?: ImmersivePreferences
  onAttemptComplete?: (meta: ImmersiveAttemptMeta) => void; onProgress?: (meta: Pick<ImmersiveAttemptMeta, 'elapsedMs' | 'errors' | 'typedCount' | 'currentWordIndex'>) => void
  onNavigate?: (direction: 'previous' | 'next') => void; onAutoAdvance?: () => void; onMark?: (kind: 'mastered' | 'new') => void | boolean
  onPlay?: () => void; onCompletionPlay?: () => void; actionsRef?: Ref<ImmersiveTyperActions>
  onComposingChange?: (composing: boolean) => void
  onCompleteStateChange?: (complete: boolean) => void; onAttemptReset?: () => void
  displaySentenceInitial?: boolean
}

function hydrate(expected: string, value: string, punctuationOptional: boolean) { return applyImmersiveText(createImmersiveTypingState(expected, punctuationOptional), value, punctuationOptional).state }
function nativeAnswer(state: ImmersiveTypingState, punctuationOptional: boolean) { return immersiveSubmittedAnswer(state, punctuationOptional) }
function hasEditableTarget(target: EventTarget | null) { return target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"], [data-reading-edit-control]')) }

export function SentenceTyper(props: Props) {
  const owner = useImmersivePracticeController()
  const expected = props.item.target
  const { item, value, disabled = false, inputError, usedAssists, label = '输入英文句子', inputId = 'immersive-sentence-input', itemKey = expected, punctuationOptional = false, submitDisabled = false, preferences = DEFAULT_IMMERSIVE_PREFERENCES, displaySentenceInitial = false } = props
  const latest = useRef(props); latest.current = props
  const inputRef = useRef<HTMLInputElement>(null)
  const typer = useTyper(item, value, punctuationOptional, itemKey)
  const stateRef = useRef(typer.state); stateRef.current = typer.state
  const [errorWord, setErrorWord] = useState<number | undefined>(undefined)
  const [reviewVisible, setReviewVisible] = useState(false)
  const [showAnswer, setShowAnswer] = useState(false)
  const [status, setStatus] = useState('')
  const startedAt = useRef(performance.now())
  const completedElapsed = useRef<number | undefined>(undefined)
  const completionSent = useRef(false)
  const saveFailed = useRef(false)
  const composing = useRef(false)
  const discardComposition = useRef(false)
  const compositionTarget = useRef({ itemKey, expected })
  const commitEnterUntil = useRef(0)
  const revealTimer = useRef<number | undefined>(undefined)
  const assists = useRef<readonly AssistKind[]>(mergeUsedAssists(usedAssists))
  const nativeBuffer = useRef(nativeAnswer(stateRef.current, punctuationOptional))
  const generation = useRef(0)

  const words = useMemo(() => splitImmersiveWords(expected), [expected])
  const displayWords = useMemo(() => displaySentenceInitial ? splitImmersiveWords(capitalizeSentenceInitial(expected)) : words, [displaySentenceInitial, expected, words])
  const initialWordIndex = useMemo(() => displaySentenceInitial && capitalizeSentenceInitial(words[0] ?? '') !== (words[0] ?? '') ? 0 : -1, [displaySentenceInitial, words])
  const rowStyle = useMemo(() => ({ '--slot-units': words.reduce((sum, word) => sum + Array.from(word).filter(char => !/\p{P}/u.test(char)).length * .55 + .5, 0), '--slot-gap-total': `${Math.max(0, words.length - 1) * 12}px` } as CSSProperties), [words])
  const elapsed = () => Math.round(performance.now() - startedAt.current)
  const sync = (next: ImmersiveTypingState, notify = true) => {
    nativeBuffer.current = nativeAnswer(next, punctuationOptional)
    if (inputRef.current) inputRef.current.value = nativeBuffer.current
    if (notify) latest.current.onChange(nativeBuffer.current)
    latest.current.onProgress?.({ elapsedMs: elapsed(), errors: next.errors, typedCount: next.typedCount, currentWordIndex: next.currentWordIndex })
  }
  const cancelReveal = () => { if (revealTimer.current !== undefined) window.clearTimeout(revealTimer.current); revealTimer.current = undefined }
  const startCompletionReveal = () => {
    if (completedElapsed.current !== undefined) return
    completedElapsed.current = elapsed()
    ;(latest.current.onCompletionPlay ?? latest.current.onPlay)?.()
    // The only lifecycle delay: cards appear after 500ms and keep this input mounted.
    cancelReveal(); const scheduled = generation.current
    revealTimer.current = window.setTimeout(() => {
      revealTimer.current = undefined
      if (scheduled === generation.current && stateRef.current.completed && !latest.current.disabled && !latest.current.submitDisabled) {
        setReviewVisible(true); latest.current.onCompleteStateChange?.(true)
      }
    }, 500)
  }
  const recordAssist = (assist: AssistKind) => {
    if (assists.current.includes(assist)) return
    assists.current = mergeUsedAssists(assists.current, [assist]); latest.current.onAssistShown(assist)
  }
  const abandonComposition = (restore = true) => {
    if (!composing.current && !discardComposition.current) return
    composing.current = false
    discardComposition.current = true
    commitEnterUntil.current = performance.now() + 80
    latest.current.onComposingChange?.(false)
    if (restore && inputRef.current) inputRef.current.value = nativeBuffer.current
  }
  const reset = () => {
    cancelReveal(); generation.current += 1; completionSent.current = false; saveFailed.current = false; completedElapsed.current = undefined; startedAt.current = performance.now()
    abandonComposition()
    // A retry is a new local-practice cycle, allocated before publishing zero progress.
    latest.current.onAttemptReset?.()
    const next = typer.reset(); stateRef.current = next; sync(next); setReviewVisible(false); setShowAnswer(false); setStatus(''); setErrorWord(undefined); latest.current.onCompleteStateChange?.(false)
  }
  const submit = () => {
    const current = latest.current
    if (completionSent.current || current.disabled || current.submitDisabled || composing.current || (!stateRef.current.completed && !showAnswer)) return false
    completionSent.current = true
    const answer = immersiveSubmittedAnswer(stateRef.current, current.punctuationOptional).trim()
    current.onAttemptComplete?.({ answer, elapsedMs: completedElapsed.current ?? elapsed(), errors: stateRef.current.errors, typedCount: stateRef.current.typedCount, assists: assists.current, independent: false, revealed: showAnswer, currentWordIndex: stateRef.current.currentWordIndex })
    if (current.onSubmit(answer) === false) { completionSent.current = false; saveFailed.current = true; setStatus('本次作答尚未保存，请检查存储后再按 Enter 重试。'); return false }
    saveFailed.current = false; setStatus(''); return true
  }
  const check = () => {
    if (disabled || submitDisabled || composing.current) return false
    consumeNative(inputRef.current?.value ?? nativeBuffer.current)
    if (stateRef.current.completed || showAnswer) return submit()
    setStatus('请先完成当前句；不会时可显示答案，再按 Enter 确认。'); return false
  }
  const reveal = () => { if (!disabled && !submitDisabled && !composing.current) { recordAssist('answer'); setShowAnswer(true) } }

  const accept = (text: string) => {
    if (disabled || submitDisabled || composing.current || reviewVisible) return
    const result = typer.input(text)
    stateRef.current = result.state
    if (result.mismatch) setErrorWord(result.rejected?.wordIndex)
    else setErrorWord(undefined)
    sync(result.state)
    if (result.state.errors >= 3 && preferences.showHints && preferences.mode === 'hard') recordAssist('first-letter')
    if (result.completedNow) startCompletionReveal()
  }
  const backspace = () => { if (disabled || submitDisabled || composing.current) return; cancelReveal(); setReviewVisible(false); latest.current.onCompleteStateChange?.(false); const next = typer.backspace(); stateRef.current = next; if (!next.completed) completedElapsed.current = undefined; setErrorWord(undefined); sync(next) }
  const consumeNative = (proposed: string) => {
    if (latest.current.disabled || latest.current.submitDisabled || composing.current) return
    if (proposed === nativeBuffer.current) return
    const old = stateRef.current
    if (proposed.startsWith(nativeBuffer.current)) { accept(proposed.slice(nativeBuffer.current.length)); return }
    const rebuilt = applyImmersiveText(createImmersiveTypingState(expected, punctuationOptional), proposed, punctuationOptional)
    const oldAccepted = old.accepted.reduce((count, word) => count + Array.from(word).length, 0)
    const rebuiltAccepted = rebuilt.state.accepted.reduce((count, word) => count + Array.from(word).length, 0)
    const next = { ...rebuilt.state, errors: old.errors + rebuilt.state.errors }
    stateRef.current = typer.replace(next, Math.max(0, rebuiltAccepted - oldAccepted)); sync(stateRef.current)
    if (rebuilt.mismatch) setErrorWord(rebuilt.rejected?.wordIndex)
    else setErrorWord(undefined)
    if (!stateRef.current.completed) { cancelReveal(); setReviewVisible(false); latest.current.onCompleteStateChange?.(false); completedElapsed.current = undefined }
    else if (!old.completed) startCompletionReveal()
  }
  const completeAnimation = (event: React.AnimationEvent<HTMLDivElement>) => {
    if (event.animationName !== 'immersiveReviewDwell' || event.target !== event.currentTarget || !preferences.autoNext || disabled || submitDisabled || !stateRef.current.completed || completionSent.current) return
    if (submit()) { if (latest.current.onAutoAdvance) latest.current.onAutoAdvance(); else latest.current.onNavigate?.('next') }
  }

  useImperativeHandle(props.actionsRef, () => ({ focus: () => inputRef.current?.focus({ preventScroll: true }), reveal, check, reset, status: () => saveFailed.current ? 'save-failed' : completionSent.current ? 'submitted' : stateRef.current.completed || showAnswer ? 'ready' : 'incomplete', keyDown: event => keyboardHandler.current(event) }))
  useEffect(() => () => { abandonComposition(false); cancelReveal() }, [])
  useEffect(() => {
    const prior = compositionTarget.current
    compositionTarget.current = { itemKey, expected }
    if (prior.itemKey !== itemKey || prior.expected !== expected) abandonComposition()
    cancelReveal(); generation.current += 1; const next = typer.reset(value); stateRef.current = next; nativeBuffer.current = nativeAnswer(next, punctuationOptional); startedAt.current = performance.now(); completionSent.current = false; saveFailed.current = false; completedElapsed.current = undefined; assists.current = mergeUsedAssists(latest.current.usedAssists); setShowAnswer(assists.current.includes('answer')); setReviewVisible(false); setStatus(''); setErrorWord(undefined); latest.current.onCompleteStateChange?.(false); if (!disabled && !submitDisabled) inputRef.current?.focus({ preventScroll: true })
    // Reset only on target/replay, never while typing.
  }, [expected, itemKey, punctuationOptional])
  useEffect(() => { assists.current = mergeUsedAssists(assists.current, usedAssists); if (assists.current.includes('answer')) setShowAnswer(true) }, [usedAssists])
  useEffect(() => {
    if (composing.current || value === nativeBuffer.current || disabled || submitDisabled) return
    const rebuilt = hydrate(expected, value, punctuationOptional)
    stateRef.current = typer.replace({ ...rebuilt, errors: stateRef.current.errors, typedCount: stateRef.current.typedCount })
    sync(stateRef.current, false)
  }, [value])
  useEffect(() => {
    if (disabled || submitDisabled) return
    // Actual live correctness colouring is always visible in immersive input.
    recordAssist('live-color')
    if (latest.current.helpers.length) recordAssist('length')
    if (latest.current.helpers.firstLetter || (preferences.showHints && (preferences.mode === 'easy' || preferences.mode === 'normal'))) recordAssist('first-letter')
    if (preferences.showHints && preferences.mode === 'easy') recordAssist('length')
  }, [itemKey, expected, disabled, submitDisabled, preferences.mode, preferences.showHints, props.helpers.length, props.helpers.firstLetter, props.helpers.liveColor])
  useEffect(() => {
    if (!disabled && !submitDisabled) {
      inputRef.current?.focus({ preventScroll: true })
      if (stateRef.current.completed && !reviewVisible && revealTimer.current === undefined) { const scheduled = generation.current; revealTimer.current = window.setTimeout(() => { revealTimer.current = undefined; if (scheduled === generation.current && stateRef.current.completed && !latest.current.disabled && !latest.current.submitDisabled) { setReviewVisible(true); latest.current.onCompleteStateChange?.(true) } }, 500) }
    } else { abandonComposition(); cancelReveal(); generation.current += 1 }
  }, [disabled, submitDisabled, reviewVisible])

  const keyboardHandler = useRef<(event: globalThis.KeyboardEvent) => void>(() => undefined)
  keyboardHandler.current = (event: globalThis.KeyboardEvent) => {
      const current = latest.current
      if (event.defaultPrevented || current.disabled || current.submitDisabled || composing.current || event.isComposing || event.keyCode === 229 || hasEditableTarget(event.target) && event.target !== inputRef.current) return
      if (event.key === 'Enter' && performance.now() < commitEnterUntil.current) { event.preventDefault(); return }
      const shortcut = typingShortcutAction(event)
      if (shortcut) {
        event.preventDefault()
        if (event.repeat) return
        if (shortcut === 'play') current.onPlay?.()
        else if (shortcut === 'mastered') { if (current.onMark?.('mastered') !== true) current.onNavigate?.('next') }
        else if (shortcut === 'new') current.onMark?.('new')
        else if (shortcut === 'reveal') { if (reviewVisible) reset(); else reveal() }
        else if (reviewVisible) { if (submit()) { if (current.onAutoAdvance) current.onAutoAdvance(); else current.onNavigate?.('next') } }
        else check()
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); if (!event.repeat) current.onNavigate?.(event.key === 'ArrowLeft' ? 'previous' : 'next'); return }
      if (event.key === 'Backspace') { event.preventDefault(); backspace(); return }
      if (reviewVisible || Array.from(event.key).length !== 1) return
      event.preventDefault(); const sound = getTypingKeySound({ key: event.key, repeat: event.repeat, ctrlKey: false, metaKey: false, altKey: false, isComposing: false, compositionActive: false }); if (sound) current.onSound?.(sound); accept(event.key)
    }

  useEffect(() => {
    if (owner) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => keyboardHandler.current(event)
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [Boolean(owner)])

  const hintFor = (index: number) => {
    const word = words[index] ?? ''
    if (showAnswer) return word
    if (preferences.showHints && preferences.mode === 'easy') return word
    if ((preferences.showHints && preferences.mode === 'normal') || latest.current.helpers.firstLetter) return index === stateRef.current.currentWordIndex && !stateRef.current.accepted[index] ? word.slice(0, 1) : ''
    if (preferences.showHints && preferences.mode === 'hard' && stateRef.current.errors >= 3 && index === stateRef.current.currentWordIndex) return word.slice(0, 1)
    return ''
  }
  const completed = typer.state.completed
  return <div className={`immersiveSentenceTyper${completed ? ' is-complete' : ''}${reviewVisible ? ' is-review-visible' : ''}`} onMouseDown={event => { if (!(event.target as HTMLElement).closest('button')) inputRef.current?.focus({ preventScroll: true }) }}>
    {reviewVisible ? <div className="immersiveReviewStage" data-paused={submitDisabled || disabled} onAnimationEnd={completeAnimation}><ReviewRow item={item} onPlay={props.onPlay} displaySentenceInitial={displaySentenceInitial}/></div> : <div className="immersiveSentenceWords" style={rowStyle} aria-hidden="true">{words.map((word, index) => {
      const slotState: WordSlotState = index < typer.state.currentWordIndex || completed ? 'done' : index === typer.state.currentWordIndex ? (errorWord === index ? 'error' : 'active') : 'todo'
      // Remount only the error slot on a repeated wrong key so CSS can replay its animations.
      const slotKey = errorWord === index ? `${index}-${word}-${typer.state.errors}` : `${index}-${word}`
      const display = (text: string) => index === initialWordIndex ? capitalizeSentenceInitial(text) : text
      return <span key={slotKey} onAnimationEnd={event => { if (event.animationName === 'immersiveErrorLine') setErrorWord(previous => previous === index ? undefined : previous) }}><WordSlot target={displayWords[index] ?? word} typed={display(typer.state.accepted[index] ?? '')} state={slotState} hint={display(hintFor(index))} /></span>
    })}</div>}
    <label className="srOnly" htmlFor={inputId}>{label}</label><input ref={inputRef} id={inputId} className="immersiveSentenceNative" defaultValue={nativeBuffer.current} disabled={disabled} aria-invalid={Boolean(inputError)} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en"
      onChange={event => { if (!composing.current && !discardComposition.current) consumeNative(event.currentTarget.value) }}
      onPaste={event => { event.preventDefault(); if (disabled || submitDisabled || composing.current) return; const pasted = event.clipboardData.getData('text'); const input = event.currentTarget; const start = input.selectionStart ?? input.value.length; const end = input.selectionEnd ?? start; const proposed = `${input.value.slice(0, start)}${pasted}${input.value.slice(end)}`; input.value = proposed; consumeNative(proposed) }}
      onCompositionStart={() => { discardComposition.current = false; compositionTarget.current = { itemKey: latest.current.itemKey ?? latest.current.item.target, expected: latest.current.item.target }; composing.current = true; latest.current.onComposingChange?.(true) }}
      onCompositionEnd={(event: CompositionEvent<HTMLInputElement>) => {
        const target = compositionTarget.current
        const current = latest.current
        const stale = discardComposition.current || target.itemKey !== (current.itemKey ?? current.item.target) || target.expected !== current.item.target || current.disabled || current.submitDisabled
        composing.current = false; current.onComposingChange?.(false); commitEnterUntil.current = performance.now() + 80
        if (stale) { event.currentTarget.value = nativeBuffer.current; return }
        consumeNative(event.currentTarget.value)
      }} />
    {inputError && <p className="immersiveSentenceError" role="alert">{inputError}</p>}{status && <p className="immersiveSentenceStatus" role="status">{status}</p>}
    <div className="immersiveSentenceTools srOnly"><button type="button" onClick={reveal}>显示答案</button><button type="button" onClick={check}>检查</button></div>
  </div>
}
