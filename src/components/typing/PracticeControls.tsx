import { Settings2, Volume2, VolumeX, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Modal } from '../common/Modal'
import { SegmentedControl } from '../common/SegmentedControl'
import { Button } from '../ui/button'
import type { SentenceInputMode } from './usePracticePreferences'
import { prepareTypingSounds, setTypingSoundEnabled, setTypingSoundVolume } from './typingSounds'

export function PracticeControls({ soundEnabled, soundVolume, onSoundEnabledChange, onSoundVolumeChange, sentenceInputMode, onSentenceInputModeChange, showInputMode = true }: { soundEnabled: boolean; soundVolume: number; onSoundEnabledChange: (enabled: boolean) => void; onSoundVolumeChange: (volume: number) => void; sentenceInputMode?: SentenceInputMode; onSentenceInputModeChange?: (mode: SentenceInputMode) => void; showInputMode?: boolean }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  return <><div className="practiceControls glass" aria-label="练习偏好">
    <Button type="button" variant="icon" className="practiceSoundToggle" aria-label={soundEnabled ? '关闭按键音效' : '开启按键音效'} aria-pressed={soundEnabled} onClick={() => { if (!soundEnabled) prepareTypingSounds?.(); setTypingSoundEnabled?.(!soundEnabled); onSoundEnabledChange(!soundEnabled) }}>{soundEnabled ? <Volume2 size={19}/> : <VolumeX size={19}/>}</Button>
    <Button ref={triggerRef} type="button" variant="icon" aria-label="练习偏好" onClick={() => setOpen(true)}><Settings2 size={19}/></Button>
  </div><Modal open={open} onClose={() => setOpen(false)} triggerRef={triggerRef} ariaLabel="练习偏好" className="practicePreferencesDialog">
      <div className="practicePreferencesTitle"><h2>练习偏好</h2><Button type="button" variant="icon" aria-label="关闭练习偏好" onClick={() => setOpen(false)}><X size={18}/></Button></div>
      <p>音效仅在你按键或点击后播放；重置学习记录不会重置此偏好。</p>
      <label className="practiceVolume"><span>音量</span><input type="range" min="0" max="1" step="0.05" value={soundVolume} onChange={event => { const next = Number(event.target.value); setTypingSoundVolume?.(next); onSoundVolumeChange(next) }}/></label>
      {showInputMode && sentenceInputMode && onSentenceInputModeChange && <div className="practiceInputMode"><span>句子输入</span><SegmentedControl ariaLabel="句子输入方式" value={sentenceInputMode} onChange={onSentenceInputModeChange} items={[{ value: 'full', label: '整句' }, { value: 'guided', label: '逐词引导' }]}/></div>}
    </Modal></>
}
