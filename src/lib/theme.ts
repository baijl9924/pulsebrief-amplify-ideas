// Adaptive color-scheme controller following Modern Web Guidance (`dark-mode-toggle`):
// - Reflects overrides via <meta name="color-scheme"> ("light dark" | "light" | "dark").
// - Two-state header toggle reverts to system default when target matches current OS preference.
// - Never retroactively removes stored override when OS matchMedia flips.

export type StoredColorScheme = 'light' | 'dark' | null

const STORAGE_KEY = 'color-scheme'

export function getSystemColorScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light'
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function readStoredColorScheme(): StoredColorScheme {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

export function getEffectiveColorScheme(stored: StoredColorScheme = readStoredColorScheme()): 'light' | 'dark' {
  return stored ?? getSystemColorScheme()
}

export function applyColorSchemeToDocument(stored: StoredColorScheme): void {
  if (typeof document === 'undefined') return
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
  const nextContent = stored ?? 'light dark'
  if (meta) {
    meta.content = nextContent
  }
}

export function toggleColorScheme(): { stored: StoredColorScheme; effective: 'light' | 'dark' } {
  const currentEffective = getEffectiveColorScheme()
  const target: 'light' | 'dark' = currentEffective === 'dark' ? 'light' : 'dark'
  const system = getSystemColorScheme()

  let nextStored: StoredColorScheme = null
  if (target !== system) {
    nextStored = target
    try {
      window.localStorage.setItem(STORAGE_KEY, target)
    } catch {
      // Still apply in-memory even if persistence is blocked
    }
  } else {
    nextStored = null
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  }

  applyColorSchemeToDocument(nextStored)
  return { stored: nextStored, effective: target }
}

export function subscribeColorSchemeStorage(onUpdate: (stored: StoredColorScheme) => void): () => void {
  const handler = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return
    const next = event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : null
    applyColorSchemeToDocument(next)
    onUpdate(next)
  }
  window.addEventListener('storage', handler)
  return () => window.removeEventListener('storage', handler)
}
