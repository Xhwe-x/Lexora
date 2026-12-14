import { Pause, Play } from 'lucide-react'
import { GlassSelect } from '../common/GlassSelect'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReaderCue } from '../../features/reader/state'
import { getActiveCue, getAudioProgress } from '../../features/reader/audioSync'
import { canPlayReaderAudio, shouldPersistAudio } from '../../features/reader/audioPersistence'
import { SpeechButton } from '../audio/SpeechButton'
import { Button } from '../ui/button'
import { isDesktop } from '../../lib/platform'

type ReaderAudioProps = {
  audioUrl?: string
  cues?: ReaderCue[]
  fallbackText: string
  initialTimeMs?: number
  initialProgress?: number
  onCueChange: (cue?: ReaderCue) => void
  onProgress: (progress: number, currentTimeMs: number) => void
  onPersist: (progress: number, currentTimeMs: number) => void
}

export function ReaderAudioControls(props: ReaderAudioProps) {
  const { audioUrl, fallbackText } = props
  if (!canPlayReaderAudio(audioUrl, isDesktop())) {
    return <div className="readerAudioControls readerAudioFallback"><SpeechButton localOnly text={fallbackText} size="small"/><span>{audioUrl ? '桌面端使用浏览器语音播放' : '使用浏览器语音播放'}</span></div>
  }
  return <AudioPlayer key={audioUrl} {...props} audioUrl={audioUrl}/>
}

function formatAudioTime(seconds: number) {
  const whole = Math.floor(seconds)
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`
}

function AudioPlayer({ audioUrl, cues = [], initialTimeMs = 0, initialProgress = 0, onCueChange, onProgress, onPersist }: ReaderAudioProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const [error, setError] = useState(false)
  const [timeline, setTimeline] = useState({ current: 0, duration: 0 })
  const lastPersistedAtRef = useRef<number | null>(null)
  const initialTimeRef = useRef(initialTimeMs)
  const latestProgressRef = useRef({ progress: initialProgress, currentTimeMs: initialTimeMs })
  const onPersistRef = useRef(onPersist)
  const restoringRef = useRef(false)
  const interactedRef = useRef(false)
  const dirtyRef = useRef(false)

  useLayoutEffect(() => { onPersistRef.current = onPersist }, [onPersist])

  const reportProgress = useCallback((force = false) => {
    if (!dirtyRef.current) return
    const now = Date.now()
    if (!force && !shouldPersistAudio(lastPersistedAtRef.current, now)) return
    lastPersistedAtRef.current = now
    dirtyRef.current = false
    const { progress, currentTimeMs } = latestProgressRef.current
    onPersistRef.current(progress, currentTimeMs)
  }, [])

  const syncTimeline = useCallback((audio: HTMLAudioElement) => {
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0
    const current = Number.isFinite(audio.currentTime) ? Math.max(0, Math.min(audio.currentTime, duration)) : 0
    setTimeline(previous => previous.current === current && previous.duration === duration ? previous : { current, duration })
  }, [])

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate
  }, [rate])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const restoreTime = () => {
      if (initialTimeRef.current > 0 && Number.isFinite(audio.duration)) {
        const target = Math.min(initialTimeRef.current / 1000, audio.duration)
        if (target !== audio.currentTime) {
          restoringRef.current = true
          audio.currentTime = target
        }
      }
      syncTimeline(audio)
    }
    if (audio.readyState >= 1) restoreTime()
    else audio.addEventListener('loadedmetadata', restoreTime, { once: true })
    const flush = () => reportProgress(true)
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
      audio.removeEventListener('loadedmetadata', restoreTime)
      flush()
      if (!audio.paused) audio.pause()
    }
  }, [reportProgress, syncTimeline])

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
    syncTimeline(audio)
    if (!interactedRef.current || restoringRef.current) return
    if (!cues.length && (!Number.isFinite(audio.duration) || audio.duration <= 0)) return
    const currentTimeMs = Math.round(audio.currentTime * 1000)
    if (currentTimeMs === latestProgressRef.current.currentTimeMs) return
    const progress = cues.length ? getAudioProgress(cues, currentTimeMs) : audio.duration > 0 ? Math.round((audio.currentTime / audio.duration) * 100) : 0
    onCueChange(cues.length ? getActiveCue(cues, currentTimeMs) : undefined)
    onProgress(progress, currentTimeMs)
    dirtyRef.current = true
    latestProgressRef.current = { progress, currentTimeMs }
    reportProgress()
  }

  const onSeeked = () => {
    if (restoringRef.current) {
      restoringRef.current = false
      return
    }
    interactedRef.current = true
    updateTime()
    reportProgress(true)
  }

  const canSeek = timeline.duration > 0 && !error
  const timelineLabel = canSeek ? `${formatAudioTime(timeline.current)} / ${formatAudioTime(timeline.duration)}` : '时长未知'
  const seekTo = (time: number) => {
    const audio = audioRef.current
    if (!audio || !canSeek || !Number.isFinite(time) || !Number.isFinite(audio.duration)) return
    const target = Math.max(0, Math.min(time, audio.duration))
    if (target === audio.currentTime) return
    restoringRef.current = false
    interactedRef.current = true
    audio.currentTime = target
    syncTimeline(audio)
  }
  const seekBy = (seconds: number) => seekTo((audioRef.current?.currentTime ?? 0) + seconds)

  return <div className="readerAudioControls">
    <audio ref={audioRef} src={audioUrl} preload="metadata" aria-label="文章音频"
      onTimeUpdate={updateTime}
      onDurationChange={event => syncTimeline(event.currentTarget)}
      onSeeked={onSeeked}
      onPlay={() => { interactedRef.current = true; setPlaying(true) }}
      onPause={() => { setPlaying(false); updateTime(); reportProgress(true) }}
      onEnded={() => {
        if (!interactedRef.current) return
        const audio = audioRef.current
        if (audio) syncTimeline(audio)
        const currentTimeMs = Math.round((audio && Number.isFinite(audio.duration) ? audio.duration : audio?.currentTime ?? 0) * 1000)
        latestProgressRef.current = { progress: 100, currentTimeMs }
        dirtyRef.current = true
        setPlaying(false)
        onCueChange(undefined)
        onProgress(100, currentTimeMs)
        reportProgress(true)
      }}
      onError={() => { setError(true); setPlaying(false) }}
    />
    <Button className="readerAudioPlay" variant="secondary" type="button" onClick={togglePlayback} aria-label={playing ? '暂停文章音频' : '播放文章音频'}>{playing ? <Pause size={15}/> : <Play size={15}/>}<span>{playing ? '暂停' : '播放'}</span></Button>
    <div className="readerAudioSkips">
      <Button type="button" variant="secondary" aria-label="后退 5 秒" disabled={!canSeek} onClick={() => seekBy(-5)}>−5 秒</Button>
      <Button type="button" variant="secondary" aria-label="快进 5 秒" disabled={!canSeek} onClick={() => seekBy(5)}>+5 秒</Button>
    </div>
    <div className="readerAudioRate"><span>速度</span><GlassSelect label="播放速度" value={String(rate)} onChange={value => setRate(Number(value))} options={[{ value: '0.8', label: '0.8×' }, { value: '1', label: '1.0×' }, { value: '1.2', label: '1.2×' }]}/></div>
    <div className="readerAudioTimeline">
      <input type="range" min={0} max={timeline.duration || 1} step="any" value={timeline.current} aria-label="文章音频进度" aria-valuetext={timelineLabel} disabled={!canSeek} onChange={event => seekTo(event.currentTarget.valueAsNumber)}/>
      <span aria-hidden="true">{timelineLabel}</span>
    </div>
    {error && <span className="readerAudioError" role="alert">音频无法加载或播放，请检查音频地址后重试。</span>}
  </div>
}
