import { useEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { makePracticeEvidence, mergeUsedAssists, type AssistKind } from '../../learning/practiceEvidence'
import { Button } from '../ui/button'
import { getLiveCharacterStates, MAX_LIVE_CHARACTER_INPUT, type LiveCharacterState } from '../../features/typing/characterDiff'
import { getTypingKeySound } from './typingKeySound'
import type { TypingSound } from './typingSounds'
import { SentenceTyper, type ImmersiveAttemptMeta, type ImmersiveTyperActions } from './SentenceTyper'
import { useImmersivePracticeController } from './ImmersivePracticeContext'
import type { Ref } from 'react'
import type { ImmersivePreferences } from '../../features/typing/immersivePreferences'
import { typingShortcutAction } from './typingShortcutBindings'
import { isTypingCorrect } from '../../learning/exercises'
import { toTypingItem } from '../../features/typing/reviewCards'
import type { Chunk } from '../../features/typing/types'
import { isCommittedAttempt, STORAGE_RETRY_MESSAGE, type AttemptResult } from '../../features/typing/attemptResult'

export type WordTypingInputProps = {
  value: string
  expected: string
  disabled?: boolean
  inputError?: string
  usedAssists: readonly AssistKind[]
  onChange: (value: string) => void
  onSubmit?: (finalValue: string) => void | boolean | AttemptResult
  onAttemptSubmit?: (meta: ImmersiveAttemptMeta) => AttemptResult
  onReveal: (finalValue?: string) => void | boolean | AttemptResult
  onAssistShown: (assist: AssistKind) => void | boolean
  onSound?: (sound: TypingSound) => void
  helpers: { length: boolean; firstLetter: boolean; liveColor: boolean }
  label?: string
  placeholder?: string
  inputId?: string
  itemKey?: string
  showReveal?: boolean
  showHelperStatus?: boolean
  punctuationOptional?: boolean
  submitDisabled?: boolean
  targetLabel?: string
  onComposingChange?: (composing: boolean) => void
  /** Opt-in adapter for the Phase 2 immersive sentence host. */
  immersive?: boolean
  immersivePreferences?: ImmersivePreferences
  onAttemptComplete?: (meta: ImmersiveAttemptMeta) => void
  onProgress?: (meta: Pick<ImmersiveAttemptMeta, 'elapsedMs' | 'errors' | 'typedCount' | 'currentWordIndex'>) => void
  onNavigate?: (direction: 'previous' | 'next') => void
  onAutoAdvance?: () => void
  /** Local retries may submit their own flow without changing a formal host's saved outcome. */
  localPractice?: boolean
  onMark?: (kind: 'mastered' | 'new') => void | boolean
  onPlay?: () => void
  onCompletionPlay?: () => void
  actionsRef?: Ref<ImmersiveTyperActions>
  reviewChinese?: string
  sourceWordId?: string
  /** Applies sentence casing to visual slots and review only. */
  displaySentenceInitial?: boolean
  chunks?: readonly Chunk[]
}
type Glyph = { char: string; offset: number; end: number; index: number }
type Group = { glyphs: Glyph[]; start: number; end: number }
function groupsOf(value: string): Group[] {
  const groups: Group[] = []
  let glyphIndex = 0
  let offset = 0
  let group: Group | undefined
  for (const char of value) {
    if (/\s/u.test(char)) group = undefined
    else {
      if (!group) { group = { glyphs: [], start: offset, end: offset }; groups.push(group) }
      group.glyphs.push({ char, offset, end: offset + char.length, index: glyphIndex })
      group.end = offset + char.length
    }
    offset += char.length
    glyphIndex += 1
  }
  return groups
}

function liveGlyphs(value: string) {
  const glyphs: string[] = []
  let length = 0
  for (const char of value) {
    if (length + char.length > MAX_LIVE_CHARACTER_INPUT) break
    glyphs.push(char)
    length += char.length
  }
  return glyphs
}

function punctuationTolerantStates(expected: string, input: string, enabled: boolean): LiveCharacterState[] {
  const punctuation = /\p{P}/u
  const rawGlyphs = liveGlyphs(input)
  const cleanExpected = liveGlyphs(expected).filter(char => !punctuation.test(char)).join('')
  const cleanInput = rawGlyphs.filter(char => !punctuation.test(char)).join('')
  const cleanStates = getLiveCharacterStates(cleanExpected, cleanInput, enabled)
  let cleanIndex = 0
  return rawGlyphs.map(raw => {
    if (punctuation.test(raw)) return { raw, state: enabled ? 'ignored' : 'normal' }
    const state = cleanStates[cleanIndex++]
    return state ? { ...state, raw } : { raw, state: enabled ? 'ignored' : 'normal' }
  })
}

export function WordTypingInput(props: WordTypingInputProps) {
  const owner = useImmersivePracticeController()
  const answerMode = props.immersivePreferences?.answerMode ?? owner?.preferences.answerMode ?? 'follow'
  const ownerReview = owner?.reviewEntry?.text === props.expected ? owner.reviewEntry : undefined
  const reviewChinese = props.reviewChinese ?? ownerReview?.zh
  const reviewSourceWordId = props.sourceWordId ?? ownerReview?.sourceWordId
  const item = useMemo(() => toTypingItem(props.itemKey ?? props.expected, props.expected, reviewChinese ?? '', reviewSourceWordId, props.chunks), [props.itemKey, props.expected, reviewChinese, reviewSourceWordId, props.chunks])
  useEffect(() => {
    if (!props.immersive) return
    owner?.onInputReady(props.localPractice)
    owner?.onProgress({ elapsedMs: 0, errors: 0, typedCount: 0, currentWordIndex: 0 })
  }, [props.immersive, props.itemKey, props.expected, props.localPractice, answerMode])
  useEffect(() => {
    if (!props.immersive || !owner?.registerActiveInput) return
    return owner.registerActiveInput({ text: props.expected, zh: reviewChinese, sourceWordId: reviewSourceWordId })
  }, [owner?.registerActiveInput, props.immersive, props.expected, reviewChinese, reviewSourceWordId])
  if (props.immersive && answerMode === 'free') return <LegacyWordTypingInput {...props} submitDisabled={props.submitDisabled || owner?.paused} onComposingChange={value => { props.onComposingChange?.(value); owner?.onComposingChange(value) }}/>
  if (props.immersive) return <SentenceTyper {...props} item={item} label={props.label ?? '输入英文单词'} inputId={props.inputId ?? 'word-typing-input'} preferences={props.immersivePreferences ?? owner?.preferences}
    submitDisabled={props.submitDisabled || owner?.paused} actionsRef={props.actionsRef ?? owner?.actionsRef}
    // The guided slots themselves are always assisted. Do not turn a blank mount into a saved draft.
    onAssistShown={kind => { if (kind !== 'live-color') return props.onAssistShown(kind) }}
    onChange={value => {
      if (value) props.onAssistShown('live-color')
      props.onChange(value); owner?.onDraft(value)
    }}
    onProgress={progress => { props.onProgress?.(progress); owner?.onProgress(progress) }}
    onAttemptComplete={meta => { props.onAttemptComplete?.(meta); owner?.onAttemptComplete(meta, props.localPractice) }}
    onSubmit={value => { const result = props.onSubmit?.(value); if (isCommittedAttempt(result)) owner?.onCommitted(props.localPractice); return result }}
    onAttemptSubmit={props.onAttemptSubmit ? meta => { const result = props.onAttemptSubmit!(meta); if (isCommittedAttempt(result)) owner?.onCommitted(props.localPractice); return result } : undefined}
    onNavigate={owner?.onNavigate ?? props.onNavigate} onAutoAdvance={props.onAutoAdvance ?? (props.localPractice ? () => undefined : owner?.onAutoAdvance)} onMark={props.onMark ?? owner?.onMark} onPlay={props.onPlay ?? owner?.onPlay} onCompletionPlay={props.onCompletionPlay ?? owner?.onCompletionPlay}
    onComposingChange={composing => { props.onComposingChange?.(composing); owner?.onComposingChange(composing) }} onCompleteStateChange={owner?.onCompleteStateChange}
    onAttemptReset={() => owner?.onInputReady(props.localPractice)}/>
  return <LegacyWordTypingInput {...props}/>
}

function LegacyWordTypingInput(props: WordTypingInputProps) {
  const owner = useImmersivePracticeController()
  const {
  value, expected, disabled = false, inputError, usedAssists, onChange, onSubmit, onReveal,
  onAssistShown, onSound, helpers, label = '输入英文单词', placeholder, inputId = 'word-typing-input',
  itemKey = expected, showReveal = true, showHelperStatus = true, punctuationOptional = false, submitDisabled = false, targetLabel = '请拼写单词', onComposingChange,
} = props
  const cardRef = useRef<HTMLDivElement>(null)
  const currentCellRef = useRef<HTMLSpanElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  const discardComposition = useRef(false)
  const storedReveal = Boolean(props.immersive && props.onAttemptSubmit && usedAssists.includes('answer'))
  const [{ revealed, storageError }, setAttemptState] = useState({ revealed: storedReveal, submitted: false, storageError: false })
  const attemptState = useRef({ revealed: storedReveal, submitted: false, storageError: false })
  const updateAttemptState = (next: typeof attemptState.current) => { attemptState.current = next; setAttemptState(next) }
  useEffect(() => { updateAttemptState({ revealed: storedReveal, submitted: false, storageError: false }) }, [itemKey, expected])
  useEffect(() => {
    if (storedReveal && !attemptState.current.revealed) updateAttemptState({ ...attemptState.current, revealed: true })
  }, [storedReveal])
  const compositionTarget = useRef({ itemKey, expected })
  const compositionChangeRef = useRef(onComposingChange)
  compositionChangeRef.current = onComposingChange
  useEffect(() => () => {
    if (composing.current) { composing.current = false; compositionChangeRef.current?.(false) }
  }, [])
  const commitEnterUntil = useRef(0)
  // Per-input attempt metadata is accumulated by the existing immersive owner.
  const freeMetrics = useRef({ draft: value, typedCount: 0, errors: 0, revision: 0, checkedRevision: -1, startedAt: performance.now() })
  const publishFreeProgress = () => {
    if (!props.immersive) return
    const current = freeMetrics.current
    const progress = { elapsedMs: Math.round(performance.now() - current.startedAt), typedCount: current.typedCount, errors: current.errors, currentWordIndex: Math.max(0, current.draft.trim().split(/\s+/u).filter(Boolean).length - 1) }
    props.onProgress?.(progress)
    owner?.onProgress(progress)
    owner?.onDraft(current.draft)
  }
  const trackFreeDraft = (draft: string, inserted?: string | null) => {
    if (!props.immersive || (draft === freeMetrics.current.draft && !inserted)) return
    const current = freeMetrics.current
    const before = Array.from(current.draft), after = Array.from(draft)
    let prefix = 0, suffix = 0
    while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix += 1
    while (suffix < before.length - prefix && suffix < after.length - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix += 1
    current.typedCount += inserted ? Array.from(inserted).length : after.length - prefix - suffix
    current.draft = draft
    current.revision += 1
    publishFreeProgress()
  }
  useEffect(() => {
    freeMetrics.current = { draft: value, typedCount: 0, errors: 0, revision: 0, checkedRevision: -1, startedAt: performance.now() }
  }, [itemKey, expected])
  const announced = useRef<{ key: string; kinds: Set<AssistKind> }>({ key: itemKey, kinds: new Set() })
  const [visualValue, setVisualValue] = useState(value)
  const [selection, setSelection] = useState({ start: value.length, end: value.length })
  const liveStates = useMemo(() => punctuationOptional
    ? punctuationTolerantStates(expected, visualValue, helpers.liveColor)
    : getLiveCharacterStates(expected, visualValue, helpers.liveColor), [expected, helpers.liveColor, punctuationOptional, visualValue])
  const typedGroups = useMemo(() => groupsOf(visualValue), [visualValue])
  const expectedGroups = useMemo(() => groupsOf(expected.replace(/\p{P}/gu, '')), [expected])
  let caretGroup = typedGroups.findIndex(group => selection.start >= group.start && selection.start <= group.end)
  if (caretGroup < 0) {
    caretGroup = typedGroups.findIndex(group => group.start > selection.start)
    if (caretGroup < 0) caretGroup = typedGroups.length
  }
  const currentGroup = typedGroups[caretGroup]
  const caretCell = currentGroup ? currentGroup.glyphs.filter(glyph => glyph.end <= selection.start).length : 0
  const groupCount = Math.max(typedGroups.length, helpers.length ? expectedGroups.length : 0, caretGroup + 1, 1)

  useEffect(() => {
    const prior = compositionTarget.current
    compositionTarget.current = { itemKey, expected }
    if ((prior.itemKey === itemKey && prior.expected === expected) || !composing.current) return
    // A different target cancels only the previous target's composition buffer.
    composing.current = false
    discardComposition.current = true
    commitEnterUntil.current = performance.now() + 80
    compositionChangeRef.current?.(false)
    if (inputRef.current) inputRef.current.value = value
    setVisualValue(value)
    setSelection({ start: value.length, end: value.length })
  }, [expected, itemKey, value])
  useEffect(() => {
    if (composing.current) return
    const input = inputRef.current
    if (input && input.value !== value) {
      input.value = value
      const start = Math.min(input.selectionStart ?? value.length, value.length)
      setSelection({ start, end: Math.min(input.selectionEnd ?? start, value.length) })
    }
    setVisualValue(value)
    freeMetrics.current.draft = value
  }, [value])
  useEffect(() => { if (!disabled) inputRef.current?.focus() }, [disabled, itemKey])
  useEffect(() => {
    if (disabled || composing.current) return
    if (announced.current.key !== itemKey) announced.current = { key: itemKey, kinds: new Set() }
    if (props.immersive && !visualValue.trim()) return
    const enabled: [AssistKind, boolean][] = [['length', helpers.length], ['first-letter', helpers.firstLetter], ['live-color', helpers.liveColor]]
    for (const [kind, active] of enabled) {
      if (!active || usedAssists.includes(kind) || announced.current.kinds.has(kind)) continue
      announced.current.kinds.add(kind)
      onAssistShown(kind)
    }
  }, [disabled, helpers.firstLetter, helpers.length, helpers.liveColor, itemKey, onAssistShown, props.immersive, usedAssists, visualValue])

  useEffect(() => {
    const card = cardRef.current
    const cell = currentCellRef.current
    if (!card || !cell) return
    const left = cell.offsetLeft
    const right = left + cell.offsetWidth
    if (left < card.scrollLeft) card.scrollLeft = left
    else if (right > card.scrollLeft + card.clientWidth) card.scrollLeft = right - card.clientWidth
  }, [visualValue, selection.start, helpers.length])

  const syncSelection = () => {
    if (composing.current) return
    const input = inputRef.current
    if (input) setSelection({ start: input.selectionStart ?? input.value.length, end: input.selectionEnd ?? input.value.length })
  }
  const blocked = () => disabled || composing.current
  const matchesTarget = (answer: string) => {
    const comparable = (text: string) => punctuationOptional ? text.replace(/\p{P}/gu, '') : text
    return isTypingCorrect(comparable(answer), comparable(expected))
  }
  const reportFreeAttempt = (answer: string, revealed: boolean, report = true) => {
    const current = freeMetrics.current
    const aids = mergeUsedAssists(usedAssists, [...announced.current.kinds])
    const evidence = makePracticeEvidence(matchesTarget(answer), aids, revealed || aids.includes('answer'))
    const meta: ImmersiveAttemptMeta = {
      answerMode: 'free', answer, ...evidence,
      elapsedMs: Math.round(performance.now() - current.startedAt), typedCount: current.typedCount,
      errors: current.errors, currentWordIndex: Math.max(0, answer.split(/\s+/u).length - 1)
    }
    if (report) { props.onAttemptComplete?.(meta); owner?.onAttemptComplete(meta, props.localPractice) }
    return meta
  }
  const submit = () => {
    if (blocked() || submitDisabled) return
    if (props.onAttemptSubmit && attemptState.current.submitted) return false
    const rawValue = inputRef.current?.value ?? value
    const finalValue = rawValue.trim()
    if (props.immersive) {
      trackFreeDraft(rawValue)
      const current = freeMetrics.current
      if (finalValue && current.checkedRevision !== current.revision) {
        if (!matchesTarget(finalValue)) current.errors += 1
        current.checkedRevision = current.revision
      }
      publishFreeProgress()
    }
    const modernReveal = Boolean(props.onAttemptSubmit && attemptState.current.revealed)
    const meta = finalValue || modernReveal ? reportFreeAttempt(finalValue, modernReveal) : undefined
    const result = props.onAttemptSubmit ? props.onAttemptSubmit(meta ?? reportFreeAttempt(finalValue, false, false)) : onSubmit?.(finalValue)
    const committed = isCommittedAttempt(result)
    if (props.onAttemptSubmit) updateAttemptState({ revealed: modernReveal, submitted: committed, storageError: typeof result === 'object' && result.kind === 'storage' })
    if (committed && props.immersive) owner?.onCommitted(props.localPractice)
    return committed
  }
  const reveal = () => {
    if (blocked() || submitDisabled || !showReveal) return
    if (props.onAttemptSubmit && props.immersive) {
      if (attemptState.current.submitted || attemptState.current.revealed) return
      if (onAssistShown('answer') === false) return
      updateAttemptState({ revealed: true, submitted: false, storageError: false })
      return
    }
    const finalValue = inputRef.current?.value.trim() ?? value.trim()
    reportFreeAttempt(finalValue, true)
    const result = onReveal(finalValue)
    if (isCommittedAttempt(result) && props.immersive) owner?.onCommitted(props.localPractice)
  }
  const focusCell = (offset: number) => {
    if (disabled || composing.current) return
    const input = inputRef.current
    if (!input) return
    input.focus()
    const position = Math.min(offset, input.value.length)
    input.setSelectionRange(position, position)
    setSelection({ start: position, end: position })
  }
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.defaultPrevented || event.nativeEvent.defaultPrevented) return
    const ime = composing.current || event.nativeEvent.isComposing || event.keyCode === 229
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!ime && !event.repeat && !blocked() && performance.now() >= commitEnterUntil.current) {
        if (!event.ctrlKey && !event.metaKey && !event.altKey) onSound?.('return')
        submit()
      }
      return
    }
    if (event.ctrlKey && event.key === ';') {
      event.preventDefault()
      if (!ime && !event.repeat) reveal()
      return
    }
    if (disabled || ime) return
    commitEnterUntil.current = 0
    const sound = getTypingKeySound({
      key: event.key, repeat: event.repeat, ctrlKey: event.ctrlKey, metaKey: event.metaKey,
      altKey: event.altKey, isComposing: event.nativeEvent.isComposing, compositionActive: composing.current
    })
    if (sound) onSound?.(sound)
  }
  useImperativeHandle(props.immersive ? props.actionsRef ?? owner?.actionsRef : undefined, () => ({
    focus: () => inputRef.current?.focus({ preventScroll: true }),
    reveal,
    check: () => submit() ?? false,
    reset: () => {
      if (composing.current) return
      owner?.onInputReady(props.localPractice)
      updateAttemptState({ revealed: storedReveal, submitted: false, storageError: false })
      freeMetrics.current = { draft: '', typedCount: 0, errors: 0, revision: 0, checkedRevision: -1, startedAt: performance.now() }
      if (inputRef.current) inputRef.current.value = ''
      setVisualValue(''); onChange(''); publishFreeProgress()
    },
    status: () => {
      const current = attemptState.current
      return current.storageError ? 'save-failed' : current.submitted ? 'submitted' : (inputRef.current?.value ?? value).trim() || current.revealed ? 'ready' : 'incomplete'
    },
    keyDown: event => {
      if (event.defaultPrevented || disabled || submitDisabled || composing.current || event.isComposing || event.keyCode === 229) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]') && event.target !== inputRef.current) return
      const shortcut = typingShortcutAction(event)
      if (shortcut === 'check' || shortcut === 'reveal') {
        event.preventDefault()
        if (event.repeat || performance.now() < commitEnterUntil.current) return
        if (shortcut === 'check') submit(); else reveal()
      }
    }
  }))
  const enabledHelpers = []
  if (helpers.length) enabledHelpers.push('长度')
  if (helpers.firstLetter) enabledHelpers.push('首字母')
  if (helpers.liveColor) enabledHelpers.push('即时判色')
  const status = enabledHelpers.length
    ? `辅助已开启（${enabledHelpers.join('、')}），本题不计入独立回忆；可在偏好中关闭。`
    : usedAssists.length ? '此前使用的辅助会被记录。' : ''
  const errorId = `${inputId}-error`
  return <form className="typingSurface typingSurface-word typingSurface-manual"
    onMouseDown={event => {
      const target = event.target as HTMLElement
      if (disabled || composing.current || target.closest('button, .wordCellCard')) return
      event.preventDefault()
      inputRef.current?.focus({ preventScroll: true })
    }} onSubmit={event => { event.preventDefault(); submit() }}>
    <p className="wordTypingTarget">{targetLabel}</p>
    {showHelperStatus && <p className="wordTypingAssistStatus" aria-hidden={!status}>{status || '\u00a0'}</p>}
    <label className="srOnly" htmlFor={inputId}>{label}</label>
    <div ref={cardRef} className="wordCellCard" onMouseDown={event => {
      if (blocked()) return
      const target = event.target as HTMLElement
      if (target.closest('.wordCell[data-offset]')) {
        event.preventDefault()
        return
      }
      const card = event.currentTarget
      const scrollbarHeight = card.offsetHeight - card.clientHeight
      const isScrollbarPress = target === card && scrollbarHeight > 0 && event.clientY >= card.getBoundingClientRect().bottom - scrollbarHeight
      if (isScrollbarPress) return
      event.preventDefault()
      inputRef.current?.focus({ preventScroll: true })
    }} onClick={event => {
      const cell = (event.target as HTMLElement).closest<HTMLElement>('.wordCell[data-offset]')
      if (!cell || !event.currentTarget.contains(cell)) return
      const offset = Number(cell.dataset.offset)
      if (Number.isFinite(offset)) focusCell(offset)
    }}>
      <div className="wordCellTrack">
      {Array.from({ length: groupCount }, (_, groupIndex) => {
        const group = typedGroups[groupIndex]
        const expectedGroup = expectedGroups[groupIndex]
        const cellCount = Math.max(group?.glyphs.length ?? 0, helpers.length ? expectedGroup?.glyphs.length ?? 0 : 0,
          groupIndex === caretGroup ? caretCell + 1 : 0)
        return <div className="wordCellGroup" key={groupIndex} aria-hidden="true">
          {Array.from({ length: cellCount }, (_, cellIndex) => {
            const glyph = group?.glyphs[cellIndex]
            const offset = glyph?.offset ?? group?.end ?? visualValue.length
            const char = glyph?.char ?? (helpers.firstLetter && groupIndex === 0 && cellIndex === 0 && !visualValue.trim() ? expectedGroups[0]?.glyphs[0]?.char : '')
            const current = groupIndex === caretGroup && cellIndex === caretCell
            const selected = glyph && glyph.offset < selection.end && glyph.end > selection.start
            const live = glyph ? liveStates[glyph.index]?.state : undefined
            return <span ref={current ? currentCellRef : undefined} key={cellIndex} data-offset={offset}
              className={`wordCell${current ? ' is-current' : ''}${selected ? ' is-selected' : ''}${live === 'match' ? ' is-match' : ''}${live === 'mismatch' ? ' is-mismatch' : ''}`}>{char}</span>
          })}
        </div>
      })}
      </div>
    </div>
    <input id={inputId} ref={inputRef} className="wordTypingNative" defaultValue={value} disabled={disabled} placeholder={placeholder}
        aria-label={helpers.length ? `${label}，共 ${expectedGroups.reduce((count, group) => count + group.glyphs.length, 0)} 个${expectedGroups.length > 1 ? '字符' : '字母'}` : undefined}
        aria-invalid={Boolean(inputError)} aria-describedby={inputError ? errorId : undefined}
        onChange={event => {
          if (composing.current) return
          setVisualValue(event.currentTarget.value)
          syncSelection()
          const native = event.nativeEvent as InputEvent
          const compositionEcho = performance.now() < commitEnterUntil.current && event.currentTarget.value === freeMetrics.current.draft
          trackFreeDraft(event.currentTarget.value, !compositionEcho && native.inputType?.startsWith('insert') ? native.data : undefined)
          onChange(event.currentTarget.value)
        }} onSelect={syncSelection}
        onCompositionStart={() => { discardComposition.current = false; composing.current = true; compositionChangeRef.current?.(true) }}
        onCompositionEnd={event => {
          if (discardComposition.current) {
            discardComposition.current = false
            event.currentTarget.value = value
            setVisualValue(value)
            syncSelection()
            return
          }
          composing.current = false
          compositionChangeRef.current?.(false)
          commitEnterUntil.current = performance.now() + 80
          const finalValue = event.currentTarget.value
          setVisualValue(finalValue)
          syncSelection()
          trackFreeDraft(finalValue, event.data)
          onChange(finalValue)
        }} onKeyDown={keyDown} onKeyUp={event => { if (event.key === 'Enter') commitEnterUntil.current = 0 }}
        autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en"/>
    {revealed && <p role="status">参考答案：<span lang="en">{expected}</span>。按 Enter 确认。</p>}
    {storageError && !inputError && <p role="alert">{STORAGE_RETRY_MESSAGE}</p>}
    {inputError && <p id={errorId} className="wordTypingError" role="alert">{inputError}</p>}
    {!disabled && !props.immersive && <div className="wordTypingActions">
      {showReveal && <Button type="button" variant="secondary" disabled={submitDisabled} onClick={reveal}>不会，看答案 <kbd>Ctrl + ;</kbd></Button>}
      <Button type="submit" className="typingSubmit" disabled={submitDisabled || !visualValue.trim()}>检查答案 <kbd>Enter</kbd></Button>
    </div>}
  </form>
}
