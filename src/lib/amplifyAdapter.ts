import { createClient } from '@aws-amplifygen3/backend-client-js'
import type { Database } from '../db.types'
import type {
  ActionItem,
  ActionPriority,
  ActionStatus,
  AuthSessionUser,
  CreateActionItemInput,
  CreateIncidentInput,
  CreateRunbookCheckInput,
  CreateTimelineEventInput,
  Incident,
  IncidentStatus,
  PulseBriefSnapshot,
  RunbookCategory,
  RunbookCheck,
  Severity,
  TimelineEvent,
  TimelineEventType,
  Workspace,
  WorkspaceRole,
} from '../types'

type AmplifyClient = ReturnType<typeof createClient<Database>>

let cachedClient: AmplifyClient | null = null

export function getAmplifyBackendConfig(): {
  url: string
  publishableKey: string
  isConfigured: boolean
} {
  const url = (import.meta.env.AMPLIFY_BACKEND_URL ?? '').trim()
  const publishableKey = (import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '').trim()
  return {
    url,
    publishableKey,
    isConfigured: url.length > 0 && publishableKey.length > 0,
  }
}

export function getAmplifyClient(): AmplifyClient | null {
  const cfg = getAmplifyBackendConfig()
  if (!cfg.isConfigured) return null
  if (!cachedClient) {
    cachedClient = createClient<Database>(cfg.url, cfg.publishableKey)
  }
  return cachedClient
}

export function mapAuthError(error: { code?: string | null; status?: number; message?: string }): string {
  if (error.status === 0) {
    return 'Cannot reach the Amplify backend right now. Verify your connection or switch to Local Sandbox.'
  }
  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'Email or password does not match an active account.'
    case 'PASSWORD_TOO_SHORT':
      return 'Password must be at least 10 characters long.'
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'An account with this email already exists. Try signing in instead.'
    default:
      return error.message || 'Authentication request failed. Please try again.'
  }
}

function mapWorkspaceRow(row: Database['public']['Tables']['workspaces']['Row']): Workspace {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    slug: row.slug,
    createdAt: row.created_at,
  }
}

function mapIncidentRow(row: Database['public']['Tables']['incidents']['Row']): Incident {
  const factors = Array.isArray(row.contributing_factors)
    ? row.contributing_factors.map((v) => String(v))
    : []
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    ownerId: row.owner_id,
    incidentKey: row.incident_key,
    title: row.title,
    service: row.service,
    severity: row.severity as Severity,
    status: row.status as IncidentStatus,
    commander: row.commander,
    customerImpact: row.customer_impact,
    rootCause: row.root_cause,
    contributingFactors: factors,
    detectedAt: row.detected_at,
    acknowledgedAt: row.acknowledged_at,
    mitigatedAt: row.mitigated_at,
    resolvedAt: row.resolved_at,
    slaTargetMinutes: row.sla_target_minutes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapTimelineRow(row: Database['public']['Tables']['timeline_events']['Row']): TimelineEvent {
  return {
    id: row.id,
    incidentId: row.incident_id,
    workspaceId: row.workspace_id,
    ownerId: row.owner_id,
    eventType: row.event_type as TimelineEventType,
    occurredAt: row.occurred_at,
    author: row.author,
    summary: row.summary,
    evidenceRef: row.evidence_ref,
    createdAt: row.created_at,
  }
}

function mapActionRow(row: Database['public']['Tables']['action_items']['Row']): ActionItem {
  return {
    id: row.id,
    incidentId: row.incident_id,
    workspaceId: row.workspace_id,
    ownerId: row.owner_id,
    title: row.title,
    assignee: row.assignee,
    priority: row.priority as ActionPriority,
    status: row.status as ActionStatus,
    dueAt: row.due_at,
    escalated: row.escalated,
    runbookRef: row.runbook_ref,
    createdAt: row.created_at,
  }
}

function mapCheckRow(row: Database['public']['Tables']['runbook_checks']['Row']): RunbookCheck {
  return {
    id: row.id,
    incidentId: row.incident_id,
    workspaceId: row.workspace_id,
    ownerId: row.owner_id,
    stepLabel: row.step_label,
    category: row.category as RunbookCategory,
    completed: row.completed,
    verifiedBy: row.verified_by,
    createdAt: row.created_at,
  }
}

export async function getAmplifySessionUser(): Promise<AuthSessionUser | null> {
  const client = getAmplifyClient()
  if (!client) return null
  const { data, error } = await client.auth.getSession()
  if (error || !data?.session?.user) return null
  const user = data.session.user
  return {
    id: user.id,
    email: user.email ?? '',
    name: user.name ?? user.email ?? 'Amplify User',
    role: 'Lead',
  }
}

export async function signUpWithAmplify(
  email: string,
  password: string,
  name: string
): Promise<{ user: AuthSessionUser | null; error: string | null }> {
  const client = getAmplifyClient()
  if (!client) return { user: null, error: 'Amplify backend environment variables are not configured.' }

  const signUpRes = await client.auth.signUp.email({ email, password, name })
  if (signUpRes.error) {
    return { user: null, error: mapAuthError(signUpRes.error) }
  }
  const signInRes = await client.auth.signIn.email({ email, password })
  if (signInRes.error) {
    return { user: null, error: mapAuthError(signInRes.error) }
  }
  const user = await getAmplifySessionUser()
  return { user, error: null }
}

export async function signInWithAmplify(
  email: string,
  password: string
): Promise<{ user: AuthSessionUser | null; error: string | null }> {
  const client = getAmplifyClient()
  if (!client) return { user: null, error: 'Amplify backend environment variables are not configured.' }

  const res = await client.auth.signIn.email({ email, password })
  if (res.error) {
    return { user: null, error: mapAuthError(res.error) }
  }
  const user = await getAmplifySessionUser()
  return { user, error: null }
}

export async function signOutWithAmplify(): Promise<void> {
  const client = getAmplifyClient()
  if (!client) return
  await client.auth.signOut()
}

export async function fetchAmplifyWorkspaceSnapshot(
  user: AuthSessionUser
): Promise<{ snapshot: PulseBriefSnapshot; role: WorkspaceRole }> {
  const client = getAmplifyClient()
  if (!client) throw new Error('Amplify Gen 3 backend is not configured.')

  const wsQuery = await client.from('workspaces').select('*').order('id', { ascending: true }).limit(1)
  if (wsQuery.error) throw new Error(wsQuery.error.message)

  let workspaceRow = wsQuery.data?.[0]
  if (!workspaceRow) {
    const cleanSlug = `team-${user.id.replace(/[^a-z0-9]/gi, '').slice(0, 10).toLowerCase()}-${Date.now().toString(36)}`
    const created = await client
      .from('workspaces')
      .insert({
        name: `${user.name.split(' ')[0] || 'Engineering'} SRE Hub`,
        slug: cleanSlug,
      })
      .select()
      .single()
    if (created.error || !created.data) {
      throw new Error(created.error?.message || 'Unable to bootstrap workspace.')
    }
    workspaceRow = created.data
  }

  const workspaceId = workspaceRow.id
  const [memberRes, incRes, evtRes, actRes, chkRes] = await Promise.all([
    client
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', workspaceId)
      .eq('user_id', user.id)
      .maybeSingle(),
    client.from('incidents').select('*').eq('workspace_id', workspaceId).order('detected_at', { ascending: false }),
    client
      .from('timeline_events')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('occurred_at', { ascending: true }),
    client.from('action_items').select('*').eq('workspace_id', workspaceId).order('due_at', { ascending: true }),
    client.from('runbook_checks').select('*').eq('workspace_id', workspaceId).order('id', { ascending: true }),
  ])

  if (incRes.error) throw new Error(incRes.error.message)
  if (evtRes.error) throw new Error(evtRes.error.message)
  if (actRes.error) throw new Error(actRes.error.message)
  if (chkRes.error) throw new Error(chkRes.error.message)

  const role = (memberRes.data?.role as WorkspaceRole | undefined) ?? 'Lead'
  return {
    role,
    snapshot: {
      workspace: mapWorkspaceRow(workspaceRow),
      incidents: (incRes.data ?? []).map(mapIncidentRow),
      timelineEvents: (evtRes.data ?? []).map(mapTimelineRow),
      actionItems: (actRes.data ?? []).map(mapActionRow),
      runbookChecks: (chkRes.data ?? []).map(mapCheckRow),
    },
  }
}

export async function createAmplifyIncident(
  workspaceId: number,
  nextKey: string,
  input: CreateIncidentInput
): Promise<Incident> {
  const client = getAmplifyClient()
  if (!client) throw new Error('Amplify backend not configured.')

  const nowIso = new Date().toISOString()
  const { data, error } = await client
    .from('incidents')
    .insert({
      workspace_id: workspaceId,
      incident_key: nextKey,
      title: input.title,
      service: input.service,
      severity: input.severity,
      status: 'Investigating',
      commander: input.commander,
      customer_impact: input.customerImpact,
      sla_target_minutes: input.slaTargetMinutes,
      detected_at: nowIso,
      acknowledged_at: nowIso,
    })
    .select()
    .single()

  if (error || !data) throw new Error(error?.message || 'Failed to create incident.')
  return mapIncidentRow(data)
}

export async function updateAmplifyIncident(
  incidentId: number,
  patch: Partial<{
    status: IncidentStatus
    rootCause: string
    customerImpact: string
    contributingFactors: string[]
    mitigatedAt: string | null
    resolvedAt: string | null
  }>
): Promise<Incident> {
  const client = getAmplifyClient()
  if (!client) throw new Error('Amplify backend not configured.')

  const updatePayload: Database['public']['Tables']['incidents']['Update'] = {
    updated_at: new Date().toISOString(),
  }
  if (patch.status !== undefined) updatePayload.status = patch.status
  if (patch.rootCause !== undefined) updatePayload.root_cause = patch.rootCause
  if (patch.customerImpact !== undefined) updatePayload.customer_impact = patch.customerImpact
  if (patch.contributingFactors !== undefined) {
    updatePayload.contributing_factors = patch.contributingFactors
  }
  if (patch.mitigatedAt !== undefined) updatePayload.mitigated_at = patch.mitigatedAt
  if (patch.resolvedAt !== undefined) updatePayload.resolved_at = patch.resolvedAt

  const { data, error } = await client
    .from('incidents')
    .update(updatePayload)
    .eq('id', incidentId)
    .select()
    .single()

  if (error || !data) throw new Error(error?.message || 'Failed to update incident.')
  return mapIncidentRow(data)
}

export async function createAmplifyTimelineEvent(
  workspaceId: number,
  input: CreateTimelineEventInput
): Promise<TimelineEvent> {
  const client = getAmplifyClient()
  if (!client) throw new Error('Amplify backend not configured.')

  const { data, error } = await client
    .from('timeline_events')
    .insert({
      workspace_id: workspaceId,
      incident_id: input.incidentId,
      event_type: input.eventType,
      author: input.author,
      summary: input.summary,
      evidence_ref: input.evidenceRef,
      occurred_at: input.occurredAt ?? new Date().toISOString(),
    })
    .select()
    .single()

  if (error || !data) throw new Error(error?.message || 'Failed to add timeline event.')
  return mapTimelineRow(data)
}

export async function createAmplifyActionItem(
  workspaceId: number,
  input: CreateActionItemInput
): Promise<ActionItem> {
  const client = getAmplifyClient()
  if (!client) throw new Error('Amplify backend not configured.')

  const { data, error } = await client
    .from('action_items')
    .insert({
      workspace_id: workspaceId,
      incident_id: input.incidentId,
      title: input.title,
      assignee: input.assignee,
      priority: input.priority,
      status: 'Open',
      due_at: input.dueAt,
      runbook_ref: input.runbookRef,
    })
    .select()
    .single()

  if (error || !data) throw new Error(error?.message || 'Failed to add action item.')
  return mapActionRow(data)
}

export async function updateAmplifyActionItem(
  actionId: number,
  patch: Partial<{ status: ActionStatus; escalated: boolean }>
): Promise<ActionItem> {
  const client = getAmplifyClient()
  if (!client) throw new Error('Amplify backend not configured.')

  const { data, error } = await client
    .from('action_items')
    .update(patch)
    .eq('id', actionId)
    .select()
    .single()

  if (error || !data) throw new Error(error?.message || 'Failed to update action item.')
  return mapActionRow(data)
}

export async function createAmplifyRunbookCheck(
  workspaceId: number,
  input: CreateRunbookCheckInput
): Promise<RunbookCheck> {
  const client = getAmplifyClient()
  if (!client) throw new Error('Amplify backend not configured.')

  const { data, error } = await client
    .from('runbook_checks')
    .insert({
      workspace_id: workspaceId,
      incident_id: input.incidentId,
      step_label: input.stepLabel,
      category: input.category,
      completed: false,
      verified_by: '',
    })
    .select()
    .single()

  if (error || !data) throw new Error(error?.message || 'Failed to add runbook check.')
  return mapCheckRow(data)
}

export async function toggleAmplifyRunbookCheck(
  checkId: number,
  completed: boolean,
  verifiedBy: string
): Promise<RunbookCheck> {
  const client = getAmplifyClient()
  if (!client) throw new Error('Amplify backend not configured.')

  const { data, error } = await client
    .from('runbook_checks')
    .update({ completed, verified_by: completed ? verifiedBy : '' })
    .eq('id', checkId)
    .select()
    .single()

  if (error || !data) throw new Error(error?.message || 'Failed to update runbook check.')
  return mapCheckRow(data)
}
