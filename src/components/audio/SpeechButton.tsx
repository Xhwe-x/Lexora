import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { cancelSpeechRequest, speakWithRequest } from '../../lib/speech'

export function SpeechButton({ text, size = 'normal', className = '', localOnly = false, onActivate }: { text: string; size?: 'small' | 'normal' | 'large'; className?: string; localOnly?: boolean; onActivate?: () => void }) {
  const [state, setState] = useState<'idle' | 'playing' | 'error'>('idle')
  const requestRef = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (state !== 'error') return
    const timer = window.setTimeout(() => setState('idle'), localOnly ? 6000 : 1800)
    return () => window.clearTimeout(timer)
  }, [state, localOnly])
  const watchdog = useRef<number | undefined>(undefined)
  const clearWatchdog = () => { window.clearTimeout(watchdog.current); watchdog.current = undefined }
  useEffect(() => () => {
    window.clearTimeout(watchdog.current)
    if (requestRef.current !== undefined) cancelSpeechRequest(requestRef.current)
  }, [])

  const play = () => {
    onActivate?.()
    if (requestRef.current !== undefined) {
      cancelSpeechRequest(requestRef.current)
      requestRef.current = undefined
      clearWatchdog()
      setState('idle')
      return
    }
    let settled = false
    const finish = (next: 'idle' | 'error') => {
      settled = true
      requestRef.current = undefined
      clearWatchdog()
      setState(next)
    }
    const request = speakWithRequest(text, 'en-US', {
      localOnly,
      onStart: () => setState('playing'),
      onEnd: () => finish('idle'),
      onError: () => finish('error')
    })
    if (settled) return
    requestRef.current = request?.token
    if (request) {
      setState('playing')
      watchdog.current = window.setTimeout(() => {
        cancelSpeechRequest(request.token)
        requestRef.current = undefined
        setState('idle')
      }, Math.min(90000, Math.max(6000, text.length * 175)))
    }
  }

  const label = state === 'playing' ? `停止播放 ${text} 发音` : state === 'error' ? `${text} ${localOnly ? '本地发音' : '发音'}暂不可用` : `播放 ${text} 发音`
  return <><button type="button" className={`speechButton ${size} ${state} ${className}`.trim()} onClick={play} aria-label={label} aria-pressed={state === 'playing'} title={label}>
    <span className="speechRing ringOne" aria-hidden="true"/><span className="speechRing ringTwo" aria-hidden="true"/>
    {state === 'error' ? <VolumeX size={size === 'small' ? 17 : size === 'large' ? 24 : 20}/> : <Volume2 size={size === 'small' ? 17 : size === 'large' ? 24 : 20}/>}<span className="srOnly">{state === 'playing' ? '播放中' : state === 'error' ? '发音不可用' : '播放发音'}</span>
  </button>
    {localOnly && state === 'error' && <span className="speechLocalHint" role="status">请在系统设置中安装或启用英语离线语音包后重试。</span>}
  </>
}
