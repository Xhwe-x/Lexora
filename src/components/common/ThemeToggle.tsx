import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../ui/button'

type Theme = 'light' | 'dark'
const prefersDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && prefersDark()) ? 'dark' : 'light')
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  const dark = theme === 'dark'
  return <Button type="button" variant="icon" size="icon" aria-label={dark ? '切换至浅色外观' : '切换至深色外观'} title={dark ? '切换至浅色外观' : '切换至深色外观'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
    {dark ? <Sun size={18}/> : <Moon size={18}/>}<span className="srOnly">{dark ? '切换至浅色外观' : '切换至深色外观'}</span>
  </Button>
}
