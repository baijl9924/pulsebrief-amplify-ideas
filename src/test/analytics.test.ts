import { describe, expect, it } from 'vitest'
import {
  computeActionSlaState,
  computeIncidentMetrics,
  computeServiceScorecards,
  computeWorkspaceReliability,
  formatDrift,
  formatDurationMinutes,
  recommendSlaTargetMinutes,
} from '../lib/analytics'
import { createInitialDemoSnapshot } from '../lib/seedData'
import type { ActionItem, Incident } from '../types'

const FIXED_NOW = Date.parse('2026-12-26T12:00:00.000Z')

function makeIncident(overrides: Partial<Incident> = {}): Incident {
  return {
    id: 1,
    workspaceId: 1,
    ownerId: 'user-1',
    incidentKey: 'INC-500',
    title: 'API Gateway Timeout Spike',
    service: 'edge-gateway',
    severity: 'SEV-1',
    status: 'Investigating',
    commander: 'Maya Chen',
    customerImpact: '5% requests returning 504',
    rootCause: '',
    contributingFactors: [],
    detectedAt: '2026-12-26T11:00:00.000Z',
    acknowledgedAt: '2026-12-26T11:05:00.000Z',
    mitigatedAt: null,
    resolvedAt: null,
    slaTargetMinutes: 45,
    createdAt: '2026-12-26T11:00:00.000Z',
    updatedAt: '2026-12-26T11:05:00.000Z',
    ...overrides,
  }
}

describe('analytics — MTTD, MTTR & SLA Drift engine', () => {
  it('recommends tiered mitigation SLA targets by severity', () => {
    expect(recommendSlaTargetMinutes('SEV-1')).toBe(45)
    expect(recommendSlaTargetMinutes('SEV-2')).toBe(120)
    expect(recommendSlaTargetMinutes('SEV-3')).toBe(360)
    expect(recommendSlaTargetMinutes('SEV-4')).toBe(1440)
  })

  it('flags breached SLA drift when elapsed mitigation exceeds target', () => {
    const inc = makeIncident({ slaTargetMinutes: 45 })
    const metrics = computeIncidentMetrics(inc, FIXED_NOW)
    expect(metrics.mttdMinutes).toBe(5)
    expect(metrics.mttmMinutes).toBeNull()
    expect(metrics.elapsedSlaMinutes).toBe(60)
    expect(metrics.slaDriftMinutes).toBe(15)
    expect(metrics.slaBudgetPercent).toBe(133)
    expect(metrics.slaStatus).toBe('breached')
    expect(metrics.riskScore).toBeGreaterThanOrEqual(80)
  })

  it('classifies at-risk SLA between 80% and 100% budget consumption', () => {
    const inc = makeIncident({
      severity: 'SEV-2',
      slaTargetMinutes: 100,
      detectedAt: '2026-12-26T10:35:00.000Z', // 85m ago
      acknowledgedAt: '2026-12-26T10:40:00.000Z',
    })
    const metrics = computeIncidentMetrics(inc, FIXED_NOW)
    expect(metrics.slaBudgetPercent).toBe(85)
    expect(metrics.slaDriftMinutes).toBe(-15)
    expect(metrics.slaStatus).toBe('at-risk')
  })

  it('freezes mitigation SLA clock once mitigatedAt is recorded', () => {
    const inc = makeIncident({
      severity: 'SEV-2',
      status: 'Resolved',
      slaTargetMinutes: 120,
      detectedAt: '2026-12-26T08:00:00.000Z',
      acknowledgedAt: '2026-12-26T08:08:00.000Z',
      mitigatedAt: '2026-12-26T08:45:00.000Z',
      resolvedAt: '2026-12-26T09:10:00.000Z',
    })
    const metrics = computeIncidentMetrics(inc, FIXED_NOW)
    expect(metrics.mttdMinutes).toBe(8)
    expect(metrics.mttmMinutes).toBe(45)
    expect(metrics.mttrMinutes).toBe(70)
    expect(metrics.slaStatus).toBe('within-budget')
    expect(metrics.slaDriftMinutes).toBe(-75)
  })

  it('penalizes unacknowledged active incidents in riskScore and clamps to [0, 100]', () => {
    const acked = computeIncidentMetrics(makeIncident(), FIXED_NOW)
    const unacked = computeIncidentMetrics(makeIncident({ acknowledgedAt: null }), FIXED_NOW)
    expect(unacked.mttdMinutes).toBeNull()
    expect(unacked.riskScore).toBeGreaterThanOrEqual(acked.riskScore)
    expect(unacked.riskScore).toBeLessThanOrEqual(100)
  })

  it('computes action-item SLA escalation paths for overdue P0, blocked P1, and done items', () => {
    const baseAction: ActionItem = {
      id: 1,
      incidentId: 1,
      workspaceId: 1,
      ownerId: 'u1',
      title: 'Add circuit breaker',
      assignee: 'Devon',
      priority: 'P0',
      status: 'InProgress',
      dueAt: '2026-12-25T12:00:00.000Z', // 24h overdue
      escalated: false,
      runbookRef: 'RB-1',
      createdAt: '2026-12-24T12:00:00.000Z',
    }

    const p0Overdue = computeActionSlaState(baseAction, FIXED_NOW)
    expect(p0Overdue.isOverdue).toBe(true)
    expect(p0Overdue.escalationTarget).toBe('Exec')
    expect(p0Overdue.shouldAutoEscalate).toBe(true)

    const p1Blocked = computeActionSlaState(
      { ...baseAction, priority: 'P1', status: 'Blocked', dueAt: '2026-12-28T12:00:00.000Z' },
      FIXED_NOW
    )
    expect(p1Blocked.isOverdue).toBe(false)
    expect(p1Blocked.escalationTarget).toBe('Lead')

    const doneItem = computeActionSlaState({ ...baseAction, status: 'Done' }, FIXED_NOW)
    expect(doneItem.isOverdue).toBe(false)
    expect(doneItem.statusLabel).toBe('Completed')
  })

  it('aggregates workspace reliability and service scorecards sorted by SLA risk', () => {
    const demo = createInitialDemoSnapshot(FIXED_NOW)
    const summary = computeWorkspaceReliability(demo.incidents, demo.actionItems, FIXED_NOW)
    expect(summary.totalIncidents).toBe(4)
    expect(summary.activeIncidents).toBe(3)
    expect(summary.resolvedIncidents).toBe(1)
    expect(summary.slaBreachedCount).toBe(1) // INC-418 took 58m vs 45m SLA
    expect(summary.slaCompliancePercent).toBe(75)
    expect(summary.overdueActionsCount).toBe(2)

    const scorecards = computeServiceScorecards(demo.incidents, demo.actionItems, FIXED_NOW)
    expect(scorecards.length).toBe(4)
    expect(scorecards[0].service).toBe('payments-webhooks')
    expect(scorecards[0].slaCompliancePercent).toBe(0)
  })

  it('formats durations and SLA drift labels cleanly', () => {
    expect(formatDurationMinutes(null)).toBe('Pending')
    expect(formatDurationMinutes(42)).toBe('42m')
    expect(formatDurationMinutes(120)).toBe('2h')
    expect(formatDurationMinutes(135)).toBe('2h 15m')
    expect(formatDrift(15)).toBe('+15m over SLA')
    expect(formatDrift(0)).toBe('Exact SLA boundary')
    expect(formatDrift(-22)).toBe('22m buffer')
  })
})
