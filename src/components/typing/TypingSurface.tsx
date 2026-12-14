import { useRef } from 'react'
import { WordTypingInput } from './WordTypingInput'
import { prepareTypingSounds, type TypingSound } from './typingSounds'
import { ImmersivePracticeLayout } from './ImmersivePracticeLayout'
import type { ImmersiveAttemptMeta } from './SentenceTyper'
import type { AudioPreferences } from './ImmersivePracticePanels'
import type { PracticeEntry } from './useImmersivePractice'
import type { ReactNode } from 'react'
import type { AssistKind } from '../../learning/practiceEvidence'
import type { AttemptResult } from '../../features/typing/attemptResult'

type TypingSurfaceProps = {
  value: string; expected: string; disabled?: boolean; label: string; placeholder?: string; mode?: 'word' | 'sentence'
  onChange: (value: string) => void; onSubmit?: (finalValue: string) => void | boolean | AttemptResult; onAttemptSubmit?: (meta: ImmersiveAttemptMeta) => AttemptResult; onSound?: (sound: TypingSound) => void
  usedAssists?: readonly AssistKind[]; onAssistShown?: (assist: AssistKind) => void
  helpers?: { length: boolean; firstLetter: boolean; liveColor: boolean }; onReveal?: (value: string) => void | boolean; targetLabel?: string; inputError?: string
  immersive?: boolean; immersiveTitle?: string; immersiveChinese?: string; immersiveProgress?: { completed: number; total: number }; onAttemptComplete?: (meta: ImmersiveAttemptMeta) => void
  onNavigate?: (direction: 'previous' | 'next') => void; onPlay?: () => void; itemKey?: string; reading?: ReactNode; entries?: readonly PracticeEntry[]; audioPreferences?: AudioPreferences; onExit?: () => void
  onAutoAdvance?: () => void; localPractice?: boolean; sourceWordId?: string; displaySentenceInitial?: boolean; practiceType?: PracticeEntry['type']
}
export function TypingSurface({ value, expected, disabled = false, label, placeholder, mode = 'word', onChange, onSubmit, onAttemptSubmit, onSound, usedAssists = [], onAssistShown, helpers = { length: false, firstLetter: false, liveColor: false }, onReveal, targetLabel, inputError, immersive = false, immersiveTitle = '拼写练习', immersiveChinese = label, immersiveProgress, onAttemptComplete, onNavigate, onAutoAdvance, localPractice = false, onPlay, itemKey = `${mode}:${expected}`, reading, entries, audioPreferences, onExit, sourceWordId, displaySentenceInitial = mode === 'sentence', practiceType = mode === 'sentence' ? 'sentence' : 'word' }: TypingSurfaceProps) {
  const metaRef = useRef<ImmersiveAttemptMeta | undefined>(undefined)
  const submit = (finalValue: string) => {
    if (disabled || (!finalValue.trim() && !metaRef.current?.revealed)) return false
    prepareTypingSounds()
    if (immersive && metaRef.current?.revealed && onReveal) return onReveal(finalValue)
    if (!immersive) onChange(finalValue)
    return onSubmit?.(finalValue)
  }
  const input = <WordTypingInput value={value} expected={expected} disabled={disabled} label={label} placeholder={placeholder}
    inputError={inputError} targetLabel={targetLabel ?? (mode === 'sentence' ? '请拼写整句' : '请拼写单词')} inputId="typing-surface-input" itemKey={itemKey} usedAssists={usedAssists}
    helpers={helpers} onChange={onChange} onSubmit={submit} onAttemptSubmit={onAttemptSubmit ? meta => { prepareTypingSounds(); return onAttemptSubmit(meta) } : undefined} punctuationOptional={immersive && mode === 'sentence'}
    onReveal={value => onReveal?.(value ?? '')} onAssistShown={onAssistShown ?? (() => undefined)} onSound={onSound} showReveal={Boolean(onReveal || onAttemptSubmit)} showHelperStatus={false}
    immersive={immersive} localPractice={localPractice} reviewChinese={immersiveChinese} sourceWordId={sourceWordId} displaySentenceInitial={displaySentenceInitial} onAttemptComplete={meta => { metaRef.current = meta; onAttemptComplete?.(meta) }} onNavigate={onNavigate} onAutoAdvance={onAutoAdvance} onPlay={onPlay}/>
  if (!immersive) return input
  return <ImmersivePracticeLayout id={itemKey} title={immersiveTitle} chinese={immersiveChinese} expected={expected} type={practiceType} completed={immersiveProgress?.completed} total={immersiveProgress?.total} onNavigate={onNavigate} onPlay={onPlay} reading={reading} entries={entries} audioPreferences={audioPreferences} onExit={onExit}>{input}</ImmersivePracticeLayout>
}
