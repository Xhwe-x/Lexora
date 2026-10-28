import { Pause, Play, Volume2 } from 'lucide-react'
import { GlassSelect } from '../common/GlassSelect'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReaderCue } from '../../features/reader/state'
import { getActiveCue, getAudioProgress } from '../../features/reader/audioSync'
import { shouldPersistAudio } from '../../features/reader/audioPersistence'
import { SpeechButton } from '../audio/SpeechButton'
import { Button } from '../ui/button'
import { isDesktop } from '../../lib/platform'

export function ReaderAudioControls({ audioUrl, cues = [], fallbackText, initialTimeMs = 0, onCueChange, onProgress, onPersist }: {
  audioUrl?: string
  cues?: ReaderCue[]
  fallbackText: string
  initialTimeMs?: number
  onCueChange: (cue?: ReaderCue) => void
  onProgress: (progress: number, currentTimeMs: number) => void
  onPersist: (progress: number, currentTimeMs: number) => void
}) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const [error, setError] = useState(false)
  const lastPersistedAtRef = useRef<number | null>(null)
  const latestProgressRef = useRef({ progress: 0, currentTimeMs: initialTimeMs })

  const reportProgress = useCallback((force = false) => {
    const { progress, currentTimeMs } = latestProgressRef.current
    const now = Date.now()
    if (force || shouldPersistAudio(lastPersistedAtRef.current, now)) {
      lastPersistedAtRef.current = now
      onPersist(progress, currentTimeMs)
    }
  }, [onPersist])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.playbackRate = rate
  }, [rate])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const restoreTime = () => {
      if (initialTimeMs > 0 && Number.isFinite(audio.duration)) audio.currentTime = Math.min(initialTimeMs / 1000, audio.duration)
    }
    if (audio.readyState >= 1) restoreTime()
    else audio.addEventListener('loadedmetadata', restoreTime, { once: true })
    return () => { audio.removeEventListener('loadedmetadata', restoreTime); reportProgress(true); audio.pause() }
  }, [audioUrl, reportProgress])

  useEffect(() => {
    const flush = () => reportProgress(true)
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
    }
  }, [reportProgress])

  const external = Boolean(audioUrl && /^https?:/i.test(audioUrl) && (() => { try { return new URL(audioUrl).origin !== window.location.origin } catch { return false } })())
  if (!audioUrl || (isDesktop() && external)) return <div className="readerAudioControls readerAudioFallback"><SpeechButton text={fallbackText} size="small"/><span>{external ? '桌面端使用浏览器语音播放' : '使用浏览器语音播放'}</span></div>

  const togglePlayback = () => {
    const audio = audioRef.current
    if (!audio) return
    setError(false)
    if (audio.paused) {
      audio.play().then(() => setPlaying(true)).catch(() => { setError(true); setPlaying(false) })
    } else {
      audio.pause()
      setPlaying(false)
    }
  }

  const updateTime = () => {
    const audio = audioRef.current
    if (!audio) return
    const currentTimeMs = Math.round(audio.currentTime * 1000)
    const progress = cues.length ? getAudioProgress(cues, currentTimeMs) : audio.duration > 0 ? Math.round((audio.currentTime / audio.duration) * 100) : 0
    onCueChange(cues.length ? getActiveCue(cues, currentTimeMs) : undefined)
    onProgress(progress, currentTimeMs)
    latestProgressRef.current = { progress, currentTimeMs }
    reportProgress()
  }

  return <div className="readerAudioControls"><audio ref={audioRef} src={audioUrl} preload="metadata" onTimeUpdate={updateTime} onPlay={() => setPlaying(true)} onPause={() => { setPlaying(false); updateTime(); reportProgress(true) }} onEnded={() => { const currentTimeMs = Math.round((audioRef.current?.duration ?? 0) * 1000); latestProgressRef.current = { progress: 100, currentTimeMs }; setPlaying(false); onCueChange(undefined); onProgress(100, currentTimeMs); reportProgress(true) }} onError={() => { setError(true); setPlaying(false) }} aria-label="文章音频"/><Button className="readerAudioPlay" variant="secondary" type="button" onClick={togglePlayback} aria-label={playing ? '暂停文章音频' : '播放文章音频'}>{playing ? <Pause size={15}/> : <Play size={15}/>}<span>{playing ? '暂停' : '播放'}</span></Button><div className="readerAudioRate"><span>速度</span><GlassSelect label="播放速度" value={String(rate)} onChange={value => setRate(Number(value))} options={[{ value: '0.8', label: '0.8×' }, { value: '1', label: '1.0×' }, { value: '1.2', label: '1.2×' }]}/></div>{error && <span className="readerAudioError" role="alert">音频无法加载或播放，请检查音频地址后重试。</span>}<Volume2 size={15} aria-hidden="true"/></div>
}
