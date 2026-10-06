import type { ReaderCue } from './state'

export type AudioCue = ReaderCue

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function whitespaceTolerantPattern(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).map(escapeRegExp).join('\\s+')
}

export function positionCuesInText(text: string, cues: AudioCue[]): AudioCue[] {
  let searchStart = 0
  return cues.map(cue => {
    const pattern = whitespaceTolerantPattern(cue.text)
    if (!pattern) return { ...cue }
    const match = new RegExp(pattern, 'g').exec(text.slice(searchStart))
    if (!match || match.index === undefined) return { ...cue }
    const textStart = searchStart + match.index
    const textEnd = textStart + match[0].length
    searchStart = textEnd
    return { ...cue, textStart, textEnd }
  })
}

function orderedCues(cues: AudioCue[]) {
  return [...cues].filter(cue => cue.endMs > cue.startMs).sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
}

export function getActiveCue(cues: AudioCue[], currentTimeMs: number) {
  return orderedCues(cues).find(cue => currentTimeMs >= cue.startMs && currentTimeMs < cue.endMs)
}

export const getCueAtTime = getActiveCue
export const getAudioCueAtTime = getActiveCue

export function getAudioProgress(cues: AudioCue[], currentTimeMs: number) {
  const ordered = orderedCues(cues)
  if (!ordered.length) return 0
  const start = ordered[0].startMs
  const end = ordered[ordered.length - 1].endMs
  if (end <= start) return 0
  return Math.round(Math.max(0, Math.min(100, ((currentTimeMs - start) / (end - start)) * 100)))
}

export const getCueProgress = getAudioProgress
export const getCueProgressPercent = getAudioProgress
