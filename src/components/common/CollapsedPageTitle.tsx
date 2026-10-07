import { useEffect, useState, type RefObject } from 'react'

type CollapsedPageTitleProps = {
  title: string
  headingRef: RefObject<HTMLElement | null>
}

/** A visual companion for a page's semantic h1 once that heading scrolls away. */
export function CollapsedPageTitle({ title, headingRef }: CollapsedPageTitleProps) {
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    const heading = headingRef.current
    if (!heading || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setCollapsed(!entry.isIntersecting), { threshold: 0 })
    observer.observe(heading)
    return () => observer.disconnect()
  }, [headingRef])

  return <div className={`collapsedPageTitle glass${collapsed ? ' is-visible' : ''}`} aria-hidden="true">{title}</div>
}
