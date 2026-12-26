export type WorkspaceRole = 'Responder' | 'Lead' | 'Exec'

export type Severity = 'SEV-1' | 'SEV-2' | 'SEV-3' | 'SEV-4'

export type IncidentStatus = 'Investigating' | 'Mitigated' | 'Postmortem' | 'Resolved'

export type TimelineEventType =
  | 'Detection'
  | 'Triage'
  | 'Mitigation'
  | 'Communication'
  | 'RootCause'
  | 'Resolution'

export type ActionPriority = 'P0' | 'P1' | 'P2'

export type ActionStatus = 'Open' | 'InProgress' | 'Blocked' | 'Done'

export type RunbookCategory = 'Containment' | 'Verification' | 'Comms' | 'Postmortem'

export type BackendMode = 'amplify-cloud' | 'local-sandbox'

export interface Workspace {
  id: number
  ownerId: string
  name: string
  slug: string
  createdAt: string
}

export interface Incident {
  id: number
  workspaceId: number
  ownerId: string
  incidentKey: string
  title: string
  service: string
  severity: Severity
  status: IncidentStatus
  commander: string
  customerImpact: string
  rootCause: string
  contributingFactors: string[]
  detectedAt: string
  acknowledgedAt: string | null
  mitigatedAt: string | null
  resolvedAt: string | null
  slaTargetMinutes: number
  createdAt: string
  updatedAt: string
}

export interface TimelineEvent {
  id: number
  incidentId: number
  workspaceId: number
  ownerId: string
  eventType: TimelineEventType
  occurredAt: string
  author: string
  summary: string
  evidenceRef: string
  createdAt: string
}

export interface ActionItem {
  id: number
  incidentId: number
  workspaceId: number
  ownerId: string
  title: string
  assignee: string
  priority: ActionPriority
  status: ActionStatus
  dueAt: string
  escalated: boolean
  runbookRef: string
  createdAt: string
}

export interface RunbookCheck {
  id: number
  incidentId: number
  workspaceId: number
  ownerId: string
  stepLabel: string
  category: RunbookCategory
  completed: boolean
  verifiedBy: string
  createdAt: string
}

export interface AuthSessionUser {
  id: string
  email: string
  name: string
  role: WorkspaceRole
}

export interface IncidentMetrics {
  mttdMinutes: number | null
  mttmMinutes: number | null
  mttrMinutes: number
  elapsedSlaMinutes: number
  slaDriftMinutes: number
  slaBudgetPercent: number
  slaStatus: 'within-budget' | 'at-risk' | 'breached'
  riskScore: number
}

export interface ActionSlaState {
  hoursRemaining: number
  isOverdue: boolean
  isDueSoon: boolean
  escalationTarget: WorkspaceRole
  shouldAutoEscalate: boolean
  statusLabel: string
}

export interface WorkspaceReliabilitySummary {
  totalIncidents: number
  activeIncidents: number
  resolvedIncidents: number
  avgMttdMinutes: number
  avgMttmMinutes: number
  avgMttrMinutes: number
  slaCompliancePercent: number
  slaBreachedCount: number
  overdueActionsCount: number
  escalatedActionsCount: number
  openP0ActionsCount: number
  readinessScore: number
}

export interface ServiceReliabilityScorecard {
  service: string
  incidentCount: number
  activeCount: number
  avgMttrMinutes: number
  slaCompliancePercent: number
  openActionCount: number
  worstSeverity: Severity
}

export interface BlameLintFinding {
  phrase: string
  suggestion: string
  rationale: string
}

export interface CreateIncidentInput {
  title: string
  service: string
  severity: Severity
  commander: string
  customerImpact: string
  slaTargetMinutes: number
}

export interface CreateTimelineEventInput {
  incidentId: number
  eventType: TimelineEventType
  author: string
  summary: string
  evidenceRef: string
  occurredAt?: string
}

export interface CreateActionItemInput {
  incidentId: number
  title: string
  assignee: string
  priority: ActionPriority
  dueAt: string
  runbookRef: string
}

export interface CreateRunbookCheckInput {
  incidentId: number
  stepLabel: string
  category: RunbookCategory
}

export interface PulseBriefSnapshot {
  workspace: Workspace
  incidents: Incident[]
  timelineEvents: TimelineEvent[]
  actionItems: ActionItem[]
  runbookChecks: RunbookCheck[]
}
