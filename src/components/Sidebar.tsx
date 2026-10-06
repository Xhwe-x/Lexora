import { BookOpen, Brain, Home, Languages, ListChecks, UserRound } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PlacementProfile } from '../learning/placement'

export type Page = 'home' | 'words' | 'review' | 'reader' | 'my'

const items: Array<{ id: Page; label: string; icon: typeof Home }> = [
  { id: 'home', label: '今日', icon: Home },
  { id: 'words', label: '单词', icon: Languages },
  { id: 'reader', label: '阅读', icon: BookOpen },
  { id: 'review', label: '复习', icon: Brain },
  { id: 'my', label: '我的', icon: UserRound }
]

export function Sidebar({ page, onChange, placementProfile }: { page: Page; onChange: (page: Page) => void; placementProfile?: PlacementProfile | null }) {
  const navRef = useRef<HTMLElement>(null)
  const itemRefs = useRef(new Map<Page, HTMLButtonElement>())
  const [indicator, setIndicator] = useState({ left: 0, top: 0, width: 0, height: 0, ready: false })
  const updateIndicator = useCallback(() => {
    const nav = navRef.current
    const active = itemRefs.current.get(page)
    if (!nav || !active) return
    const navBox = nav.getBoundingClientRect()
    const activeBox = active.getBoundingClientRect()
    setIndicator({
      left: activeBox.left - navBox.left,
      top: activeBox.top - navBox.top,
      width: activeBox.width,
      height: activeBox.height,
      ready: true
    })
  }, [page])

  useLayoutEffect(() => { updateIndicator() }, [updateIndicator])

  useEffect(() => {
    const nav = navRef.current
    const active = itemRefs.current.get(page)
    if (!nav) return
    const onResize = () => updateIndicator()
    window.addEventListener('resize', onResize)
    if (typeof ResizeObserver === 'undefined') return () => window.removeEventListener('resize', onResize)
    const observer = new ResizeObserver(updateIndicator)
    observer.observe(nav)
    if (active) observer.observe(active)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [page, updateIndicator])

  return <aside className="sidebar glass glassSidebar" data-page-theme={page}>
    <div className="brand"><div className="brandMark" aria-hidden="true">L</div><div><strong>Lexora</strong><span>Learn in one flow</span></div></div>
    <nav ref={navRef} aria-label="主要导航"><span className="sidebarNavIndicator navLiquidIndicator" aria-hidden="true" style={{ width: indicator.width, height: indicator.height, transform: `translate3d(${indicator.left}px, ${indicator.top}px, 0)`, opacity: indicator.ready ? 1 : 0 }}/>{items.map(({ id, label, icon: Icon }) => <button type="button" ref={node => { if (node) itemRefs.current.set(id, node); else itemRefs.current.delete(id) }} key={id} onClick={() => onChange(id)} className={page === id ? 'active' : ''} aria-current={page === id ? 'page' : undefined} aria-label={label} title={label}><Icon aria-hidden="true" size={19}/><span>{label}</span></button>)}</nav>
    {placementProfile && <div className="sidebarProfile" aria-label={`当前学习起点 ${placementProfile.level === 'B1' ? 'A2 主线与 B1 挑战' : placementProfile.level}，主路径 ${placementProfile.primaryTrack === 'daily' ? '日常英语' : '考试英语'}`}><div><span>当前起点</span><strong>{placementProfile.level === 'B1' ? 'A2 + B1' : placementProfile.level}</strong></div><p>{placementProfile.primaryTrack === 'daily' ? '日常英语' : '考试英语'} · 主路径</p><small>日常 {placementProfile.dailyRatio}% · 考试 {placementProfile.examRatio}%</small></div>}
    <div className="sidebarNote"><ListChecks size={17}/><span>学习记录只保存在当前浏览器。</span></div>
  </aside>
}
