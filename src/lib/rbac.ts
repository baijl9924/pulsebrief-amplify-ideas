import type { WorkspaceRole } from '../types'

export type RbacPermission =
  | 'createIncident'
  | 'appendTimeline'
  | 'editIncidentNarrative'
  | 'changeIncidentStatus'
  | 'deleteIncident'
  | 'escalateAction'
  | 'toggleRunbookCheck'
  | 'viewExecDashboard'

export interface RbacContext {
  isRecordOwner?: boolean
}

export function canPerformAction(
  role: WorkspaceRole,
  permission: RbacPermission,
  context: RbacContext = {}
): boolean {
  switch (permission) {
    case 'createIncident':
    case 'appendTimeline':
    case 'toggleRunbookCheck':
    case 'viewExecDashboard':
      return true
    case 'editIncidentNarrative':
      return role === 'Lead' || role === 'Exec' || Boolean(context.isRecordOwner)
    case 'changeIncidentStatus':
    case 'escalateAction':
      return role === 'Lead' || role === 'Exec'
    case 'deleteIncident':
      return role === 'Lead' || role === 'Exec' || Boolean(context.isRecordOwner)
  }
}

export const ROLE_DESCRIPTIONS: Record<WorkspaceRole, string> = {
  Responder:
    'On-call engineer: declares incidents, appends timeline evidence, checks off runbook steps, and edits own drafts.',
  Lead:
    'Incident Commander / SRE Lead: transitions incident states, escalates overdue SLA action items, and approves postmortems.',
  Exec:
    'Engineering Director / VP: full reliability oversight, SLA escalation governance, and executive readiness exports.',
}

export interface RlsPolicySpec {
  table: string
  rlsEnabled: boolean
  selectRule: string
  writeRule: string
  deleteRule: string
}

export const RLS_POLICY_MATRIX: RlsPolicySpec[] = [
  {
    table: 'public.workspaces',
    rlsEnabled: true,
    selectRule: 'owner_id = (select auth.uid()) OR id IN (select private.my_workspace_ids())',
    writeRule: 'INSERT/UPDATE scoped to owner_id = (select auth.uid())',
    deleteRule: 'owner_id = (select auth.uid())',
  },
  {
    table: 'public.workspace_members',
    rlsEnabled: true,
    selectRule: 'workspace_id IN (select private.my_workspace_ids())',
    writeRule: 'workspace_id IN (select private.my_lead_workspace_ids())',
    deleteRule: 'workspace_id IN (select private.my_lead_workspace_ids())',
  },
  {
    table: 'public.incidents',
    rlsEnabled: true,
    selectRule: 'workspace_id IN (select private.my_workspace_ids())',
    writeRule: 'INSERT owner_id = (select auth.uid()) & member; UPDATE workspace member',
    deleteRule: 'owner_id = (select auth.uid()) OR workspace_id IN (select private.my_lead_workspace_ids())',
  },
  {
    table: 'public.timeline_events',
    rlsEnabled: true,
    selectRule: 'workspace_id IN (select private.my_workspace_ids())',
    writeRule: 'INSERT workspace member; UPDATE owner OR Lead/Exec',
    deleteRule: 'owner_id = (select auth.uid()) OR Lead/Exec',
  },
  {
    table: 'public.action_items',
    rlsEnabled: true,
    selectRule: 'workspace_id IN (select private.my_workspace_ids())',
    writeRule: 'INSERT/UPDATE scoped to workspace_id IN (select private.my_workspace_ids())',
    deleteRule: 'owner_id = (select auth.uid()) OR Lead/Exec',
  },
  {
    table: 'public.runbook_checks',
    rlsEnabled: true,
    selectRule: 'workspace_id IN (select private.my_workspace_ids())',
    writeRule: 'INSERT/UPDATE scoped to workspace_id IN (select private.my_workspace_ids())',
    deleteRule: 'owner_id = (select auth.uid()) OR Lead/Exec',
  },
]
