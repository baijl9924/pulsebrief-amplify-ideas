import type {
  ActionItem,
  ActionSlaState,
  Incident,
  IncidentMetrics,
  ServiceReliabilityScorecard,
  Severity,
  WorkspaceReliabilitySummary,
  WorkspaceRole,
} from '../types'

const SEVERITY_RANK: Record<Severity, number> = {
  'SEV-1': 4,
  'SEV-2': 3,
  'SEV-3': 2,
  'SEV-4': 1,
}

const SEVERITY_BASE_RISK: Record<Severity, number> = {
  'SEV-1': 55,
  'SEV-2': 38,
  'SEV-3': 20,
  'SEV-4': 10,
}

export function recommendSlaTargetMinutes(severity: Severity): number {
  switch (severity) {
    case 'SEV-1':
      return 45
    case 'SEV-2':
      return 120
    case 'SEV-3':
      return 360
    case 'SEV-4':
      return 1440
  }
}

export function diffMinutes(startIso: string, endIso: string): number {
  const start = Date.parse(startIso)
  const end = Date.parse(endIso)
  if (Number.isNaN(start) || Number.isNaN(end)) return 0
  return Math.max(0, Math.round((end - start) / 60000))
}

export function computeIncidentMetrics(incident: Incident, nowMs = Date.now()): IncidentMetrics {
  const nowIso = new Date(nowMs).toISOString()
  const mttdMinutes = incident.acknowledgedAt
    ? diffMinutes(incident.detectedAt, incident.acknowledgedAt)
    : null
  const mttmMinutes = incident.mitigatedAt
    ? diffMinutes(incident.detectedAt, incident.mitigatedAt)
    : null

  const slaEndIso = incident.mitigatedAt ?? incident.resolvedAt ?? nowIso
  const elapsedSlaMinutes = diffMinutes(incident.detectedAt, slaEndIso)
  const mttrEndIso = incident.resolvedAt ?? incident.mitigatedAt ?? nowIso
  const mttrMinutes = diffMinutes(incident.detectedAt, mttrEndIso)

  const target = Math.max(1, incident.slaTargetMinutes)
  const slaDriftMinutes = elapsedSlaMinutes - target
  const slaBudgetPercent = Math.round((elapsedSlaMinutes / target) * 100)

  let slaStatus: IncidentMetrics['slaStatus'] = 'within-budget'
  if (slaDriftMinutes > 0) {
    slaStatus = 'breached'
  } else if (slaBudgetPercent >= 80) {
    slaStatus = 'at-risk'
  }

  let riskScore = SEVERITY_BASE_RISK[incident.severity]
  if (incident.status === 'Investigating') riskScore += 18
  else if (incident.status === 'Mitigated') riskScore += 8
  else if (incident.status === 'Postmortem') riskScore += 4
  else riskScore -= 10

  if (slaStatus === 'breached') {
    riskScore += Math.min(25, 12 + Math.ceil(slaDriftMinutes / 10))
  } else if (slaStatus === 'at-risk') {
    riskScore += 10
  }

  if (!incident.acknowledgedAt && incident.status === 'Investigating') {
    riskScore += 8
  }

  riskScore = Math.max(0, Math.min(100, riskScore))

  return {
    mttdMinutes,
    mttmMinutes,
    mttrMinutes,
    elapsedSlaMinutes,
    slaDriftMinutes,
    slaBudgetPercent,
    slaStatus,
    riskScore,
  }
}

export function computeActionSlaState(action: ActionItem, nowMs = Date.now()): ActionSlaState {
  if (action.status === 'Done') {
    return {
      hoursRemaining: 0,
      isOverdue: false,
      isDueSoon: false,
      escalationTarget: 'Responder',
      shouldAutoEscalate: false,
      statusLabel: 'Completed',
    }
  }

  const dueMs = Date.parse(action.dueAt)
  const hoursRemaining = Number.isNaN(dueMs)
    ? 0
    : Math.round(((dueMs - nowMs) / 3600000) * 10) / 10
  const isOverdue = hoursRemaining < 0
  const isDueSoon = !isOverdue && hoursRemaining <= 24

  let escalationTarget: WorkspaceRole = 'Responder'
  if (isOverdue && action.priority === 'P0') {
    escalationTarget = 'Exec'
  } else if (isOverdue || (isDueSoon && action.priority === 'P0') || action.status === 'Blocked') {
    escalationTarget = 'Lead'
  }

  const shouldAutoEscalate = (isOverdue && action.priority !== 'P2') || (isOverdue && Math.abs(hoursRemaining) >= 24)

  let statusLabel: string
  if (isOverdue) {
    const overdueHrs = Math.abs(hoursRemaining)
    statusLabel =
      overdueHrs >= 24
        ? `${Math.round(overdueHrs / 24)}d overdue`
        : `${Math.max(1, Math.round(overdueHrs))}h overdue`
  } else if (isDueSoon) {
    statusLabel = `Due in ${Math.max(1, Math.round(hoursRemaining))}h`
  } else {
    statusLabel = `Due in ${Math.round(hoursRemaining / 24)}d`
  }

  return {
    hoursRemaining,
    isOverdue,
    isDueSoon,
    escalationTarget,
    shouldAutoEscalate,
    statusLabel,
  }
}

export function computeWorkspaceReliability(
  incidents: Incident[],
  actions: ActionItem[],
  nowMs = Date.now()
): WorkspaceReliabilitySummary {
  const totalIncidents = incidents.length
  const activeIncidents = incidents.filter((i) => i.status !== 'Resolved').length
  const resolvedIncidents = totalIncidents - activeIncidents

  const metricsList = incidents.map((i) => computeIncidentMetrics(i, nowMs))
  const mttdSamples = metricsList
    .map((m) => m.mttdMinutes)
    .filter((v): v is number => v !== null)
  const mttmSamples = metricsList
    .map((m) => m.mttmMinutes)
    .filter((v): v is number => v !== null)

  const avgMttdMinutes = mttdSamples.length
    ? Math.round(mttdSamples.reduce((sum, n) => sum + n, 0) / mttdSamples.length)
    : 0
  const avgMttmMinutes = mttmSamples.length
    ? Math.round(mttmSamples.reduce((sum, n) => sum + n, 0) / mttmSamples.length)
    : 0
  const avgMttrMinutes = metricsList.length
    ? Math.round(metricsList.reduce((sum, m) => sum + m.mttrMinutes, 0) / metricsList.length)
    : 0

  const slaBreachedCount = metricsList.filter((m) => m.slaStatus === 'breached').length
  const slaCompliancePercent = totalIncidents
    ? Math.round(((totalIncidents - slaBreachedCount) / totalIncidents) * 100)
    : 100

  let overdueActionsCount = 0
  let escalatedActionsCount = 0
  let openP0ActionsCount = 0

  for (const item of actions) {
    const sla = computeActionSlaState(item, nowMs)
    if (sla.isOverdue) overdueActionsCount += 1
    if (item.escalated && item.status !== 'Done') escalatedActionsCount += 1
    if (item.priority === 'P0' && item.status !== 'Done') openP0ActionsCount += 1
  }

  const rawReadiness =
    100 -
    slaBreachedCount * 14 -
    overdueActionsCount * 9 -
    openP0ActionsCount * 6 -
    Math.min(15, activeIncidents * 3)
  const readinessScore = Math.max(0, Math.min(100, rawReadiness))

  return {
    totalIncidents,
    activeIncidents,
    resolvedIncidents,
    avgMttdMinutes,
    avgMttmMinutes,
    avgMttrMinutes,
    slaCompliancePercent,
    slaBreachedCount,
    overdueActionsCount,
    escalatedActionsCount,
    openP0ActionsCount,
    readinessScore,
  }
}

export function computeServiceScorecards(
  incidents: Incident[],
  actions: ActionItem[],
  nowMs = Date.now()
): ServiceReliabilityScorecard[] {
  const byService = new Map<string, Incident[]>()
  for (const incident of incidents) {
    const list = byService.get(incident.service) ?? []
    list.push(incident)
    byService.set(incident.service, list)
  }

  const incidentServiceById = new Map<number, string>(incidents.map((i) => [i.id, i.service]))

  const scorecards: ServiceReliabilityScorecard[] = []
  for (const [service, svcIncidents] of byService.entries()) {
    const metrics = svcIncidents.map((i) => computeIncidentMetrics(i, nowMs))
    const breached = metrics.filter((m) => m.slaStatus === 'breached').length
    const avgMttrMinutes = Math.round(
      metrics.reduce((sum, m) => sum + m.mttrMinutes, 0) / Math.max(1, metrics.length)
    )
    const slaCompliancePercent = Math.round(
      ((svcIncidents.length - breached) / Math.max(1, svcIncidents.length)) * 100
    )
    const activeCount = svcIncidents.filter((i) => i.status !== 'Resolved').length
    const openActionCount = actions.filter(
      (a) => a.status !== 'Done' && incidentServiceById.get(a.incidentId) === service
    ).length

    let worstSeverity: Severity = 'SEV-4'
    for (const inc of svcIncidents) {
      if (SEVERITY_RANK[inc.severity] > SEVERITY_RANK[worstSeverity]) {
        worstSeverity = inc.severity
      }
    }

    scorecards.push({
      service,
      incidentCount: svcIncidents.length,
      activeCount,
      avgMttrMinutes,
      slaCompliancePercent,
      openActionCount,
      worstSeverity,
    })
  }

  return scorecards.sort((a, b) => {
    if (a.slaCompliancePercent !== b.slaCompliancePercent) {
      return a.slaCompliancePercent - b.slaCompliancePercent
    }
    return b.incidentCount - a.incidentCount
  })
}

export function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null) return 'Pending'
  if (minutes < 60) return `${minutes}m`
  const hrs = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`
}

export function formatDrift(driftMinutes: number): string {
  if (driftMinutes > 0) return `+${formatDurationMinutes(driftMinutes)} over SLA`
  if (driftMinutes === 0) return 'Exact SLA boundary'
  return `${formatDurationMinutes(Math.abs(driftMinutes))} buffer`
}
