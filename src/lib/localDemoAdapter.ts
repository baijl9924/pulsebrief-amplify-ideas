import type { PulseBriefSnapshot } from '../types'
import { createInitialDemoSnapshot } from './seedData'

const STORAGE_KEY = 'pulsebrief.sandbox.snapshot.v1'

export function loadSandboxSnapshot(): PulseBriefSnapshot {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as PulseBriefSnapshot
      if (parsed && parsed.workspace && Array.isArray(parsed.incidents)) {
        return parsed
      }
    }
  } catch {
    // Fallback cleanly when storage is blocked or corrupted
  }
  const initial = createInitialDemoSnapshot()
  saveSandboxSnapshot(initial)
  return initial
}

export function saveSandboxSnapshot(snapshot: PulseBriefSnapshot): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    // Ignore storage quota / privacy mode errors gracefully
  }
}

export function resetSandboxSnapshot(): PulseBriefSnapshot {
  const fresh = createInitialDemoSnapshot()
  saveSandboxSnapshot(fresh)
  return fresh
}

export function nextIncidentKey(existingKeys: string[]): string {
  let maxNum = 420
  for (const key of existingKeys) {
    const match = /^INC-(\d+)$/i.exec(key.trim())
    if (match) {
      const n = Number.parseInt(match[1], 10)
      if (!Number.isNaN(n) && n > maxNum) maxNum = n
    }
  }
  return `INC-${maxNum + 1}`
}
