import { beforeEach, describe, expect, it } from 'vitest'
import {
  computeActionSlaState,
  computeIncidentMetrics,
  computeWorkspaceReliability,
} from '../lib/analytics'
import {
  loadSandboxSnapshot,
  resetSandboxSnapshot,
  saveSandboxSnapshot,
} from '../lib/localDemoAdapter'
import {
  applyColorSchemeToDocument,
  getEffectiveColorScheme,
  readStoredColorScheme,
  toggleColorScheme,
} from '../lib/theme'

describe('theme & local sandbox persistence', () => {
  beforeEach(() => {
    window.localStorage.clear()
    let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'color-scheme'
      document.head.appendChild(meta)
    }
    meta.content = 'light dark'
  })

  it('defaults to system color-scheme and cleanly pins/reverts on toggle', () => {
    expect(readStoredColorScheme()).toBeNull()
    expect(getEffectiveColorScheme()).toBe('light')

    const first = toggleColorScheme()
    expect(first.stored).toBe('dark')
    expect(first.effective).toBe('dark')
    expect(document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content).toBe('dark')

    const second = toggleColorScheme()
    expect(second.stored).toBeNull()
    expect(second.effective).toBe('light')
    expect(document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content).toBe('light dark')
  })

  it('applies explicit light color-scheme directly to <meta>', () => {
    applyColorSchemeToDocument('light')
    expect(document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content).toBe('light')
  })

  it('persists sandbox mutations to localStorage and restores defaults on reset', () => {
    const initial = loadSandboxSnapshot()
    expect(initial.incidents.length).toBeGreaterThanOrEqual(4)

    const mutated = {
      ...initial,
      workspace: { ...initial.workspace, name: 'Custom SRE Squad' },
    }
    saveSandboxSnapshot(mutated)
    expect(loadSandboxSnapshot().workspace.name).toBe('Custom SRE Squad')

    const reset = resetSandboxSnapshot()
    expect(reset.workspace.name).toBe('Core Platform SRE')
  })

  it('handles empty workspace reliability gracefully without NaN', () => {
    const summary = computeWorkspaceReliability([], [])
    expect(summary.totalIncidents).toBe(0)
    expect(summary.slaCompliancePercent).toBe(100)
    expect(summary.avgMttrMinutes).toBe(0)
    expect(summary.readinessScore).toBe(100)
  })

  it('handles future due-date actions as non-overdue and non-auto-escalating', () => {
    const now = Date.parse('2026-12-26T12:00:00.000Z')
    const state = computeActionSlaState(
      {
        id: 77,
        incidentId: 101,
        workspaceId: 1,
        ownerId: 'u1',
        title: 'Document failover drills',
        assignee: 'Jordan',
        priority: 'P2',
        status: 'Open',
        dueAt: '2026-12-31T12:00:00.000Z',
        escalated: false,
        runbookRef: '',
        createdAt: '2026-12-26T10:00:00.000Z',
      },
      now
    )
    expect(state.isOverdue).toBe(false)
    expect(state.isDueSoon).toBe(false)
    expect(state.shouldAutoEscalate).toBe(false)
    expect(state.escalationTarget).toBe('Responder')
    expect(state.statusLabel).toBe('Due in 5d')
  })

  it('computes exact SLA boundary when elapsed equals target minutes', () => {
    const now = Date.parse('2026-12-26T12:00:00.000Z')
    const metrics = computeIncidentMetrics(
      {
        id: 99,
        workspaceId: 1,
        ownerId: 'u1',
        incidentKey: 'INC-999',
        title: 'Exact Boundary Test',
        service: 'billing-core',
        severity: 'SEV-3',
        status: 'Mitigated',
        commander: 'Maya',
        customerImpact: 'Minimal',
        rootCause: 'Config typo',
        contributingFactors: [],
        detectedAt: '2026-12-26T11:00:00.000Z',
        acknowledgedAt: '2026-12-26T11:10:00.000Z',
        mitigatedAt: '2026-12-26T12:00:00.000Z',
        resolvedAt: null,
        slaTargetMinutes: 60,
        createdAt: '2026-12-26T11:00:00.000Z',
        updatedAt: '2026-12-26T12:00:00.000Z',
      },
      now
    )
    expect(metrics.slaDriftMinutes).toBe(0)
    expect(metrics.slaBudgetPercent).toBe(100)
    expect(metrics.slaStatus).toBe('at-risk')
  })
})
