import { X } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import { Button } from '../ui/button'
import { useAppPracticeNavigation } from '../typing/AppPracticeNavigation'

export function ExerciseShell({ completed, total, onExit, children, progressLabel = '今日学习', progressTitle = '今日核心任务', exitButtonRef, headerEnd }: { completed: number; total: number; onExit: () => void; children: ReactNode; progressLabel?: string; progressTitle?: string; exitButtonRef?: RefObject<HTMLButtonElement | null>; headerEnd?: ReactNode }) {
  const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 100
  const navigation = useAppPracticeNavigation()
  return <div className="sessionShell">
    <header className="sessionHeader">
      {navigation?.fallbackMenu}
      <Button ref={exitButtonRef} className="sessionExit" variant="icon" size="icon" onClick={onExit} aria-label="退出学习"><X size={22}/></Button>
      <div className="sessionProgressWrap" aria-label={`${progressTitle}已完成 ${completed} / ${total}`}>
        <div className="sessionProgressMeta"><span>{progressLabel}</span><strong>{completed} / {total}</strong></div>
        <div className="sessionProgress"><span style={{ transform: `scaleX(${percent / 100})` }}/></div>
      </div>
      <div className="sessionHeaderEnd">{headerEnd}</div>
    </header>
    <main className="exerciseStage">{children}</main>
    <div id="session-practice-panel-host" className="practicePanelHost"/>
  </div>
}
