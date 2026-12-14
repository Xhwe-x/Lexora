import { ArrowLeft, BookOpen, Check, CircleHelp, Columns2, Eye, List, ListOrdered, Maximize2, RotateCcw, Settings2, Shuffle, Star, Volume2, X, Sparkles, Plus } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import type { AnswerMode, ImmersivePreferences } from '../../features/typing/immersivePreferences'
import type { ImmersiveMark, PracticeEntry } from './useImmersivePractice'
import type { usePracticePreferences } from './usePracticePreferences'
import { useAppPracticeNavigation } from './AppPracticeNavigation'
import { typingShortcutLabels } from './typingShortcutBindings'
import { ImmersivePracticeContext } from './ImmersivePracticeContext'
import { GlassSelect } from '../common/GlassSelect'
import { registerOverlay } from '../common/glassOverlay'
import { playTypingPreview, prepareTypingSounds } from './typingSounds'
import { ThemeToggle } from '../common/ThemeToggle'

export type ImmersivePanel = 'menu' | 'course' | 'settings' | 'marks' | 'queue' | 'recent' | 'reading' | 'compare' | 'help' | 'more' | null
export type AudioPreferences = ReturnType<typeof usePracticePreferences>
type Props = {
  type: PracticeEntry['type']; onUnmark: (id: string) => void; onSelectMark: (mark: PracticeEntry) => void; onBack?: () => void
  panel: ImmersivePanel; onClose: () => void; marks: readonly ImmersiveMark[]; entries: readonly PracticeEntry[]; onSelect: (index: number) => void; recentAttempts?: ReactNode; reading?: ReactNode; expected: string; draft: string
  preferences: ImmersivePreferences; setReviewDelay: (value: 300 | 1800 | 'manual') => void; setShowHints: (value: boolean) => void; setAnswerMode: (value: AnswerMode) => void; audio: AudioPreferences; onAction: (action: 'play' | 'mastered' | 'new' | 'reveal' | 'check' | 'repeat' | 'shuffle' | 'fullscreen' | 'return') => void; onExit?: () => void; onBeforeNavigate?: (navigate: () => void) => void
  actionState: { checkLabel: string; revealLabel: string; canReveal: boolean }
  onPanel: (panel: NonNullable<ImmersivePanel>) => void
}
const headings = { menu: '课程菜单', course: '课程与练习设置', settings: '练习设置', marks: '练习标记书', queue: '句子列表', recent: '最近手动作答', reading: '结构品读', compare: '分栏对照', help: '快捷键帮助', more: '更多操作' }
export function ImmersivePracticePanels({ type, onUnmark, onSelectMark, onBack, panel, onClose, marks, entries, onSelect, recentAttempts, reading, expected, draft, preferences, setReviewDelay, setShowHints, setAnswerMode, audio, onAction, onExit, onBeforeNavigate, onPanel, actionState }: Props) {
  const navigation = useAppPracticeNavigation()
  const dialog = useRef<HTMLElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!panel) return
    dialog.current?.focus()
    return registerOverlay(() => closeRef.current())
  }, [panel])
  const unit = type === 'word' ? '词' : type === 'phrase' ? '短语' : '句'
  const listTitle = type === 'word' ? '单词列表' : type === 'phrase' ? '短语列表' : '句子列表'
  const volumePercent = Math.round(audio.soundVolume * 100)
  if (!panel) return null
  function trap(event: KeyboardEvent<HTMLElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229 || event.key !== 'Tab') return
    if (!dialog.current?.contains(event.target as Node)) return
    const nodes = Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, a[href], [tabindex="0"]'))
      .filter(node => !node.closest('[hidden], [inert]') && (!node.closest('details:not([open])') || node.matches('summary')))
    if (!nodes.length) { event.preventDefault(); return }
    const first = nodes[0], last = nodes[nodes.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first.focus() }
  }
  return <div className="immersivePanelBackdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <aside ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" className={`immersivePanel immersivePanel-${panel}`} aria-label={panel === 'queue' ? listTitle : headings[panel]} onKeyDown={trap}>
      <header>{onBack && <button type="button" onClick={onBack} aria-label="返回"><ArrowLeft size={18}/>返回</button>}<h2>{panel === 'queue' ? listTitle : headings[panel]}</h2><button type="button" onClick={onClose} aria-label="关闭面板" title="关闭面板"><X size={24}/></button></header>
      {panel === 'menu' && <div className="immersivePanelActions">{navigation?.items.map(item => <button key={item.label} type="button" disabled={item.disabled} aria-current={item.current ? 'page' : undefined} onClick={() => { onClose(); if (onBeforeNavigate) onBeforeNavigate(item.onSelect); else item.onSelect() }}>{item.label}</button>)}{navigation && <button type="button" onClick={() => onPanel('course')}>课程与练习设置</button>}<button type="button" onClick={() => onPanel('queue')}>学习内容列表</button><button type="button" onClick={() => onAction('return')}>返回当前正式题</button><button type="button" onClick={() => onAction('repeat')}>临时重练当前{unit}</button>{onExit && <button type="button" onClick={() => { onClose(); onExit() }}>返回录入 / 退出练习</button>}</div>}
      {panel === 'course' && (onBeforeNavigate && navigation?.renderCourseConfiguration ? navigation.renderCourseConfiguration(onBeforeNavigate) : navigation?.courseConfiguration)}
      {panel === 'marks' && <><p>本地练习标记，不改变复习安排。</p>{marks.length ? <ul>{marks.map(mark => <li key={mark.id} className="immersiveMark"><button type="button" onClick={() => onSelectMark(mark)}><b lang="en">{mark.text}</b><span>{mark.zh}</span><small>{mark.kind === 'mastered' ? '练习掌握标记' : '练习生词标记'}</small></button><button type="button" aria-label={`取消标记 ${mark.text}`} onClick={() => onUnmark(mark.id)}>取消标记</button></li>)}</ul> : <p>还没有练习标记。使用 {typingShortcutLabels.mastered} 或 {typingShortcutLabels.new} 添加。</p>}</>}
      {panel === 'queue' && <><p>选择内容进入临时练习；正式测试顺序和结果保持原位。</p><ol>{entries.map((entry, index) => <li key={entry.id}><button type="button" onClick={() => onSelect(index)}><span>{index + 1}. {entry.zh}</span><small lang="en">{entry.text}</small></button></li>)}</ol></>}
      {panel === 'recent' && (recentAttempts ?? <p>暂无手动作答记录</p>)}
      {panel === 'reading' && <ImmersivePracticeContext.Provider value={null}>{reading}</ImmersivePracticeContext.Provider>}
      {panel === 'compare' && <div className="immersiveComparison"><div><h3>当前输入</h3><p lang="en">{draft || '（未输入）'}</p></div><div><h3>参考表达</h3><p lang="en">{expected}</p></div></div>}
      {panel === 'settings' && <div className="immersiveSettings">
        <div className="immersiveSettingsAppearance"><span>外观</span><ThemeToggle/></div>
        <div className="immersiveSettingRow"><span>作答方式</span><GlassSelect label="作答方式" value={preferences.answerMode ?? 'follow'} onChange={value => setAnswerMode(value === 'free' ? 'free' : 'follow')} options={[{ value: 'follow', label: '跟打' }, { value: 'free', label: '自由输入' }]}/></div>
        <p>跟打属于辅助练习，计入「主动回忆」；自由输入计入「拼写」，也纳入「主动回忆」。</p>
        <div className="immersiveSettingRow"><span>自动下一题</span><GlassSelect label="自动下一题" value={preferences.autoNext ? String(preferences.reviewDelayMs ?? 1800) : 'manual'} onChange={value => setReviewDelay(value === 'manual' ? 'manual' : value === '300' ? 300 : 1800)} options={[{ value: '300', label: '极速 300ms' }, { value: '1800', label: '标准 1800ms' }, { value: 'manual', label: '手动下一题' }]}/></div>
        {preferences.answerMode === 'free' && <fieldset><legend>自由输入辅助</legend>
          <label><span>显示长度</span><input type="checkbox" checked={audio.wordLengthHint} onChange={event => audio.setWordLengthHint(event.target.checked)}/></label>
          <label><span>首字母提示</span><input type="checkbox" checked={audio.firstLetterHint} onChange={event => audio.setFirstLetterHint(event.target.checked)}/></label>
          <label><span>即时判色</span><input type="checkbox" checked={audio.liveColorHint} onChange={event => audio.setLiveColorHint(event.target.checked)}/></label>
          <small>使用辅助后答对此题，不计入独立回忆样本。</small>
        </fieldset>}
        <label><span>显示提示字母</span><input type="checkbox" checked={Boolean(preferences.showHints)} onChange={event => setShowHints(event.target.checked)}/></label>
        <label><span>按键音效</span><input type="checkbox" checked={audio.soundEnabled} onChange={event => audio.setSoundEnabled(event.target.checked)}/></label>
        <label><span>答对 / 答错提示音</span><input type="checkbox" checked={audio.feedbackSoundEnabled} onChange={event => audio.setFeedbackSoundEnabled(event.target.checked)}/></label>
        <label><span>音量</span><span className="immersiveVolumeControl"><input type="range" min="0" max="1" step="0.05" value={audio.soundVolume} aria-valuetext={`${volumePercent}%`} onChange={event => audio.setSoundVolume(Number(event.target.value))}/><span className="immersiveVolumePercent" aria-hidden="true">{volumePercent}%</span></span></label>
        <div className="immersiveSettingRow immersiveSoundStyleRow"><span>音效风格</span>
          <button type="button" className="immersivePreview" onClick={() => { prepareTypingSounds(); playTypingPreview(audio.soundStyle, audio.soundVolume) }}><Volume2 size={16}/>试听</button>
          <GlassSelect label="音效风格" value={audio.soundStyle} onChange={value => audio.setSoundStyle(value === 'mechanical' || value === 'typewriter' ? value : 'soft')} options={[{ value: 'soft', label: '轻敲' }, { value: 'mechanical', label: '机械键盘' }, { value: 'typewriter', label: '打字机' }]}/>
        </div>
        <label><span>完成后自动朗读</span><input type="checkbox" checked={audio.autoPronounce} onChange={event => audio.setAutoPronounce(event.target.checked)}/></label>
        <div className="immersiveSettingRow"><span>朗读语速</span><GlassSelect label="朗读语速" value={audio.speechRate} onChange={value => audio.setSpeechRate(value === 'slow' ? 'slow' : 'normal')} options={[{ value: 'normal', label: '正常' }, { value: 'slow', label: '慢速' }]}/></div>
        <p>提示关闭时所有模式均从空槽开始；打开后，简单显示完整提示，普通显示首字母，困难累计三次错误后提示当前字符。</p>
      </div>}
      {panel === 'more' && <div className="immersivePanelActions">{navigation?.onOpenOnboarding && <button type="button" onClick={() => { onClose(); navigation.onOpenOnboarding?.() }}><Sparkles size={18}/><span>新手引导</span></button>}{navigation?.onOpenAddContent && <button type="button" onClick={() => { onClose(); navigation.onOpenAddContent?.() }}><Plus size={18}/><span>添加内容</span></button>}{([['settings', '练习设置', Settings2], ['marks', '练习标记书', BookOpen], ['recent', '最近手动作答', List], ['queue', listTitle, ListOrdered], ['reading', '结构品读', BookOpen], ['compare', '分栏对照', Columns2], ['help', '快捷键帮助', CircleHelp]] as const).map(([target, label, Icon]) => <button type="button" key={target} onClick={() => onPanel(target)}><Icon size={18} aria-hidden="true"/><span>{label}</span></button>)}{([['play', '播放发音', Volume2], ['reveal', actionState.revealLabel, Eye], ['check', actionState.checkLabel, Check], ['mastered', '标记掌握并前进', Check], ['new', '标记生词', Star], ['repeat', `重练当前${unit}`, RotateCcw], ['shuffle', '乱序临时练习', Shuffle], ['fullscreen', '切换全屏', Maximize2], ['return', '返回当前正式题', ArrowLeft]] as const).map(([action, label, Icon]) => <button type="button" key={action} disabled={action === 'reveal' && !actionState.canReveal} onClick={() => onAction(action)}><Icon size={18} aria-hidden="true"/><span>{label}</span></button>)}</div>}
      {panel === 'help' && <dl className="immersiveShortcutHelp">{[[typingShortcutLabels.play, '播放发音'], [typingShortcutLabels.mastered, '标记掌握并前进；未提交时进入临时练习'], [typingShortcutLabels.new, '本地标记生词'], [typingShortcutLabels.check, '完成后检查；显示答案后可确认不会'], [typingShortcutLabels.reveal, '临时显示答案并记录辅助'], ['← / →', `上一${unit}临时练习 / 确认并前进`], ['Backspace', '删除当前字；当前词为空时返回上一词']] .map(([key, detail]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{detail}</dd></div>)}</dl>}
    </aside>
  </div>
}
