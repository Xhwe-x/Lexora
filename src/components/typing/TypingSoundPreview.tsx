import { useState } from 'react'
import { getTypingAudioState, playTypingPreview, prepareTypingSounds, type TypingSoundStyle } from './typingSounds'

const styles: Array<{ value: TypingSoundStyle; label: string }> = [
  { value: 'soft', label: '轻敲' },
  { value: 'mechanical', label: '机械键盘' },
  { value: 'typewriter', label: '打字机' }
]
const volumes = [.2, .6, 1]
const unavailableState = { supported: false, initialized: false, state: 'unsupported' as const, activeVoices: 0 }
const readState = () => typeof getTypingAudioState === 'function' ? getTypingAudioState() : unavailableState

/** Development-only matrix for manual audio acceptance; it never mutates saved preferences. */
export function TypingSoundPreview() {
  const [state, setState] = useState(readState)
  if (!import.meta.env?.DEV) return null
  const preview = (style: TypingSoundStyle, volume: number) => {
    prepareTypingSounds()
    playTypingPreview(style, volume)
    window.setTimeout(() => setState(readState()), 0)
  }
  return <section className="typingSoundPreview" aria-label="开发音效试听">
    <h3>开发音效试听</h3>
    <p>AudioContext：{state.state} · 活动声部：{state.activeVoices}</p>
    <div>{styles.map(style => <fieldset key={style.value}><legend>{style.label}</legend>{volumes.map(volume => <button type="button" key={volume} onClick={() => preview(style.value, volume)}>{Math.round(volume * 100)}%</button>)}</fieldset>)}</div>
  </section>
}
