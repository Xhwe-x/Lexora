import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../ui/button'
import { STORAGE_KEYS } from '../../lib/storageKeys'

type Theme = 'light' | 'dark'
const prefersDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => {
    try { const stored = window.localStorage.getItem(STORAGE_KEYS.theme); if (stored === 'light' || stored === 'dark') return stored } catch { /* Use the current document preference. */ }
    return document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && prefersDark()) ? 'dark' : 'light'
  })
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#F5F5F7')
    try { window.localStorage.setItem(STORAGE_KEYS.theme, theme) } catch { /* Theme remains available for this page session. */ }
  }, [theme])
  const dark = theme === 'dark'
  return <Button type="button" variant="icon" size="icon" aria-label={dark ? '切换至浅色外观' : '切换至深色外观'} title={dark ? '切换至浅色外观' : '切换至深色外观'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
    {dark ? <Sun size={18}/> : <Moon size={18}/>}<span className="srOnly">{dark ? '切换至浅色外观' : '切换至深色外观'}</span>
  </Button>
}
