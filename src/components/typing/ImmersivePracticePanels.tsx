import { X } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import type { ImmersivePreferences } from '../../features/typing/immersivePreferences'
import type { ImmersiveMark, PracticeEntry } from './useImmersivePractice'
import type { usePracticePreferences } from './usePracticePreferences'
import { ImmersivePracticeContext } from './ImmersivePracticeContext'

export type ImmersivePanel = 'menu' | 'settings' | 'marks' | 'queue' | 'recent' | 'reading' | 'compare' | 'help' | 'more' | null
export type AudioPreferences = ReturnType<typeof usePracticePreferences>
type Props = {
  panel: ImmersivePanel; onClose: () => void; marks: readonly ImmersiveMark[]; entries: readonly PracticeEntry[]; onSelect: (index: number) => void; recentAttempts?: ReactNode; reading?: ReactNode; expected: string; draft: string
  preferences: ImmersivePreferences; setAutoNext: (value: boolean) => void; setShowHints: (value: boolean) => void; audio: AudioPreferences; onAction: (action: 'play' | 'mastered' | 'new' | 'reveal' | 'check' | 'repeat' | 'shuffle' | 'fullscreen' | 'return') => void; onExit?: () => void
  actionState: { checkLabel: string; revealLabel: string; canReveal: boolean }
  onPanel: (panel: NonNullable<ImmersivePanel>) => void
}
const headings = { menu: '课程菜单', settings: '练习设置', marks: '练习标记书', queue: '句子列表', recent: '最近手动作答', reading: '结构品读', compare: '分栏对照', help: '快捷键帮助', more: '更多操作' }
export function ImmersivePracticePanels({ panel, onClose, marks, entries, onSelect, recentAttempts, reading, expected, draft, preferences, setAutoNext, setShowHints, audio, onAction, onExit, onPanel, actionState }: Props) {
  const dialog = useRef<HTMLElement>(null)
  useEffect(() => { if (panel) dialog.current?.focus() }, [panel])
  if (!panel) return null
  function trap(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); return }
    if (event.key !== 'Tab') return
    const nodes = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]')
    if (!nodes?.length) { event.preventDefault(); return }
    const first = nodes[0], last = nodes[nodes.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first.focus() }
  }
  return <div className="immersivePanelBackdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <aside ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" className={`immersivePanel immersivePanel-${panel}`} aria-label={headings[panel]} onKeyDown={trap}>
      <header><h2>{headings[panel]}</h2><button type="button" onClick={onClose} aria-label="关闭面板" title="关闭面板"><X size={24}/></button></header>
      {panel === 'menu' && <div className="immersivePanelActions"><button type="button" onClick={() => onPanel('queue')}>学习内容列表</button><button type="button" onClick={() => onAction('return')}>返回当前正式题</button><button type="button" onClick={() => onAction('repeat')}>临时重练当前句</button>{onExit && <button type="button" onClick={onExit}>返回录入 / 退出练习</button>}</div>}
      {panel === 'marks' && <><p>本地练习标记，不改变复习安排。</p>{marks.length ? <ul>{marks.map(mark => <li key={mark.id}><b lang="en">{mark.text}</b><span>{mark.zh}</span><small>{mark.kind === 'mastered' ? '练习掌握标记' : '练习生词标记'}</small></li>)}</ul> : <p>还没有练习标记。使用 Ctrl + M 或 Ctrl + N 添加。</p>}</>}
      {panel === 'queue' && <><p>选择内容进入临时练习；正式测试顺序和结果保持原位。</p><ol>{entries.map((entry, index) => <li key={entry.id}><button type="button" onClick={() => onSelect(index)}><span>{index + 1}. {entry.zh}</span><small lang="en">{entry.text}</small></button></li>)}</ol></>}
      {panel === 'recent' && (recentAttempts ?? <p>暂无手动作答记录</p>)}
      {panel === 'reading' && <ImmersivePracticeContext.Provider value={null}>{reading}</ImmersivePracticeContext.Provider>}
      {panel === 'compare' && <div className="immersiveComparison"><div><h3>当前输入</h3><p lang="en">{draft || '（未输入）'}</p></div><div><h3>参考表达</h3><p lang="en">{expected}</p></div></div>}
      {panel === 'settings' && <div className="immersiveSettings">
        <label><span>自动下一题</span><input type="checkbox" checked={preferences.autoNext} onChange={event => setAutoNext(event.target.checked)}/></label>
        <label><span>显示提示字母</span><input type="checkbox" checked={Boolean(preferences.showHints)} onChange={event => setShowHints(event.target.checked)}/></label>
        <label><span>按键音效</span><input type="checkbox" checked={audio.soundEnabled} onChange={event => audio.setSoundEnabled(event.target.checked)}/></label>
        <label><span>答对 / 答错提示音</span><input type="checkbox" checked={audio.feedbackSoundEnabled} onChange={event => audio.setFeedbackSoundEnabled(event.target.checked)}/></label>
        <label><span>音量</span><input type="range" min="0" max="1" step="0.05" value={audio.soundVolume} onChange={event => audio.setSoundVolume(Number(event.target.value))}/></label>
        <label><span>音效风格</span><select value={audio.soundStyle} onChange={event => audio.setSoundStyle(event.target.value as 'soft' | 'mechanical' | 'typewriter')}><option value="soft">轻敲</option><option value="mechanical">机械键盘</option><option value="typewriter">打字机</option></select></label>
        <label><span>完成后自动朗读</span><input type="checkbox" checked={audio.autoPronounce} onChange={event => audio.setAutoPronounce(event.target.checked)}/></label>
        <label><span>朗读语速</span><select value={audio.speechRate} onChange={event => audio.setSpeechRate(event.target.value as 'slow' | 'normal')}><option value="normal">正常</option><option value="slow">慢速</option></select></label>
        <p>提示关闭时所有模式均从空槽开始；打开后，简单显示完整提示，普通显示首字母，困难累计三次错误后提示当前字符。</p>
      </div>}
      {panel === 'more' && <div className="immersivePanelActions">{([['settings', '练习设置'], ['marks', '练习标记书'], ['recent', '最近手动作答'], ['queue', '句子列表'], ['reading', '结构品读'], ['compare', '分栏对照'], ['help', '快捷键帮助']] as const).map(([target, label]) => <button type="button" key={target} onClick={() => onPanel(target)}>{label}</button>)}{([['play', '播放发音'], ['reveal', actionState.revealLabel], ['check', actionState.checkLabel], ['mastered', '标记掌握并前进'], ['new', '标记生词'], ['repeat', '重练当前句'], ['shuffle', '乱序临时练习'], ['fullscreen', '切换全屏'], ['return', '返回当前正式题']] as const).map(([action, label]) => <button type="button" key={action} disabled={action === 'reveal' && !actionState.canReveal} onClick={() => onAction(action)}>{label}</button>)}</div>}
      {panel === 'help' && <dl className="immersiveShortcutHelp">{[["Ctrl + '", '播放发音'], ['Ctrl + M', '标记掌握并前进；未提交时进入临时练习'], ['Ctrl + N', '本地标记生词'], ['Enter', '完成后检查；显示答案后可确认不会'], ['Ctrl + ;', '临时显示答案并记录辅助'], ['← / →', '上一句临时练习 / 确认并前进'], ['Backspace', '删除当前字；当前词为空时返回上一词']] .map(([key, detail]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{detail}</dd></div>)}</dl>}
    </aside>
  </div>
}
