import { Menu, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import type { PlacementProfile } from '../learning/placement'
import { Modal } from './common/Modal'
import { ThemeToggle } from './common/ThemeToggle'

export type Page = 'home' | 'words' | 'review' | 'reader' | 'my'
const items: readonly { id: Page; label: string }[] = [
  { id: 'home', label: '跟打练习' }, { id: 'words', label: '单词学习' },
  { id: 'reader', label: '阅读练习' }, { id: 'review', label: '复习巩固' }, { id: 'my', label: '学习统计 / 全局设置' }
]
export function Sidebar({ page, onChange, placementProfile, onDaily, dailyLabel = '开始今日学习', completedToday, onSentences, onStudy, courseConfiguration }: { page: Page | 'study' | 'sentences'; dailyLabel?: string; completedToday?: boolean; onSentences?: () => void; onChange: (page: Page) => void; placementProfile?: PlacementProfile | null; onDaily?: () => void; onStudy?: () => void; courseConfiguration?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function select(action: () => void) { setOpen(false); action() }
  return <><button ref={trigger} type="button" className="appMenuTrigger" aria-label="打开导航菜单" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={20}/><span>Lexora</span></button>
    <Modal open={open} onClose={() => setOpen(false)} triggerRef={trigger} ariaLabel="导航菜单" className="appNavigationDrawer" backdropClassName="appNavigationBackdrop">
      <header><strong>Lexora</strong><ThemeToggle/><button type="button" aria-label="关闭导航菜单" onClick={() => setOpen(false)}><X size={20}/></button></header>
      <nav aria-label="主要导航">{items.map(item => <button type="button" key={item.id} aria-current={page === item.id ? 'page' : undefined} onClick={() => select(() => onChange(item.id))}>{item.label}</button>)}{onSentences && <button type="button" aria-current={page === 'sentences' ? 'page' : undefined} onClick={() => select(onSentences)}>句子打字</button>}{onDaily && <button type="button" disabled={completedToday} onClick={() => select(onDaily)}>{dailyLabel}</button>}{onStudy && <button type="button" aria-current={page === 'study' ? 'page' : undefined} onClick={() => select(onStudy)}>录入学习内容</button>}</nav>
      {courseConfiguration && <details><summary>课程与练习设置</summary>{courseConfiguration}</details>}
      {placementProfile && <p>当前起点 {placementProfile.level} · {placementProfile.primaryTrack === 'daily' ? '日常英语' : '考试英语'}</p>}
      <small>默认保存在此浏览器。</small>
    </Modal>
  </>
}
