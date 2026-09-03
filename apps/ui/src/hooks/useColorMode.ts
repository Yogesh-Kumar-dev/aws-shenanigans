import { useEffect, useState } from 'react'
import { applyMode, Mode } from '@cloudscape-design/global-styles'

const STORAGE_KEY = 'aws-automation:theme'
type ColorMode = 'light' | 'dark'

function initialMode(): ColorMode {
  if (typeof window === 'undefined') {
    return 'light'
  }
  const saved = window.localStorage.getItem(STORAGE_KEY)
  if (saved === 'dark' || saved === 'light') {
    return saved
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useColorMode(): [ColorMode, () => void] {
  const [mode, setMode] = useState<ColorMode>(initialMode)

  useEffect(() => {
    applyMode(mode === 'dark' ? Mode.Dark : Mode.Light)
  }, [mode])

  const toggleMode = () => {
    const next: ColorMode = mode === 'dark' ? 'light' : 'dark'
    window.localStorage.setItem(STORAGE_KEY, next)
    setMode(next)
  }

  return [mode, toggleMode]
}