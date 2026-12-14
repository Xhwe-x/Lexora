import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../ui/button'
import { currentTheme, saveTheme, themeChange } from '../../lib/theme'

export function ThemeToggle() {
  const [theme, setTheme] = useState(() => currentTheme())
  useEffect(() => {
    const update = () => setTheme(currentTheme())
    window.addEventListener(themeChange, update)
    return () => window.removeEventListener(themeChange, update)
  }, [])
  const dark = theme === 'dark'
  return <Button type="button" variant="icon" size="icon" aria-label={dark ? '切换至浅色外观' : '切换至深色外观'} title={dark ? '切换至浅色外观' : '切换至深色外观'} onClick={() => saveTheme(dark ? 'light' : 'dark')}>
    {dark ? <Sun size={18}/> : <Moon size={18}/>}<span className="srOnly">{dark ? '切换至浅色外观' : '切换至深色外观'}</span>
  </Button>
}
