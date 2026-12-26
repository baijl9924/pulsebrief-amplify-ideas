import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  BarChart3,
  CheckSquare,
  FileText,
  Layers,
  Lock,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react'
import { ActionTrackerView } from './components/ActionTrackerView'
import { AuthDialog } from './components/AuthDialog'
import { CommandBoardView } from './components/CommandBoardView'
import { DeclareIncidentDialog } from './components/DeclareIncidentDialog'
import { ExecDashboardView } from './components/ExecDashboardView'
import { IncidentWorkspaceView } from './components/IncidentWorkspaceView'
import { PostmortemStudioView } from './components/PostmortemStudioView'
import {
  createAmplifyActionItem,
  createAmplifyIncident,
  createAmplifyRunbookCheck,
  createAmplifyTimelineEvent,
  fetchAmplifyWorkspaceSnapshot,
  getAmplifyBackendConfig,
  getAmplifySessionUser,
  signInWithAmplify,
  signOutWithAmplify,
  signUpWithAmplify,
  toggleAmplifyRunbookCheck,
  updateAmplifyActionItem,
  updateAmplifyIncident,
} from './lib/amplifyAdapter'
import { computeServiceScorecards, computeWorkspaceReliability } from './lib/analytics'
import {
  loadSandboxSnapshot,
  nextIncidentKey,
  resetSandboxSnapshot,
  saveSandboxSnapshot,
} from './lib/localDemoAdapter'
import {
  getEffectiveColorScheme,
  readStoredColorScheme,
  subscribeColorSchemeStorage,
  toggleColorScheme,
} from './lib/theme'
import type {
  ActionStatus,
  AuthSessionUser,
  BackendMode,
  CreateActionItemInput,
  CreateIncidentInput,
  CreateRunbookCheckInput,
  CreateTimelineEventInput,
  IncidentStatus,
  PulseBriefSnapshot,
  WorkspaceRole,
} from './types'

type ActiveTab = 'board' | 'workspace' | 'postmortem' | 'actions' | 'exec'

const TAB_TITLES: Record<ActiveTab, string> = {
  board: 'Incident Command Board | PulseBrief',
  workspace: 'Incident Timeline & Runbook | PulseBrief',
  postmortem: 'Blameless Postmortem Studio | PulseBrief',
  actions: 'Action-Item SLA Tracker | PulseBrief',
  exec: 'Executive Reliability & RLS Audit | PulseBrief',
}

export function App() {
  const backendConfig = getAmplifyBackendConfig()
  const [activeTab, setActiveTab] = useState<ActiveTab>('board')
  const [mode, setMode] = useState<BackendMode>('local-sandbox')
  const [snapshot, setSnapshot] = useState<PulseBriefSnapshot>(() => loadSandboxSnapshot())
  const [selectedIncidentId, setSelectedIncidentId] = useState<number | null>(
    () => loadSandboxSnapshot().incidents[0]?.id ?? null
  )
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null)
  const [checkingAuth, setCheckingAuth] = useState<boolean>(backendConfig.isConfigured)
  const [role, setRole] = useState<WorkspaceRole>('Lead')

  const [declareOpen, setDeclareOpen] = useState(false)
  const [authDialogOpen, setAuthDialogOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState<string>('')
  const [effectiveTheme, setEffectiveTheme] = useState<'light' | 'dark'>(() =>
    getEffectiveColorScheme(readStoredColorScheme())
  )

  const notify = useCallback((message: string) => {
    setToastMessage(message)
  }, [])

  useEffect(() => {
    if (!toastMessage) return
    const timer = window.setTimeout(() => setToastMessage(''), 3400)
    return () => window.clearTimeout(timer)
  }, [toastMessage])

  useEffect(() => {
    document.title = TAB_TITLES[activeTab]
  }, [activeTab])

  useEffect(() => {
    return subscribeColorSchemeStorage((stored) => {
      setEffectiveTheme(getEffectiveColorScheme(stored))
    })
  }, [])

  // Restore AWS Amplify Gen 3 session on mount without blocking initial paint
  useEffect(() => {
    if (!backendConfig.isConfigured) return
    let active = true
    ;(async () => {
      try {
        const user = await getAmplifySessionUser()
        if (!active) return
        if (user) {
          const loaded = await fetchAmplifyWorkspaceSnapshot(user)
          if (!active) return
          setAuthUser({ ...user, role: loaded.role })
          setRole(loaded.role)
          setSnapshot(loaded.snapshot)
          setSelectedIncidentId(loaded.snapshot.incidents[0]?.id ?? null)
          setMode('amplify-cloud')
        }
      } catch {
        if (active) {
          notify('Amplify backend unreachable — continuing in Local Sandbox.')
        }
      } finally {
        if (active) setCheckingAuth(false)
      }
    })()
    return () => {
      active = false
    }
  }, [backendConfig.isConfigured, notify])

  const commitSandbox = useCallback((updater: (prev: PulseBriefSnapshot) => PulseBriefSnapshot) => {
    setSnapshot((prev) => {
      const next = updater(prev)
      saveSandboxSnapshot(next)
      return next
    })
  }, [])

  const selectedIncident = useMemo(
    () => snapshot.incidents.find((i) => i.id === selectedIncidentId) ?? snapshot.incidents[0] ?? null,
    [snapshot.incidents, selectedIncidentId]
  )

  const summary = useMemo(
    () => computeWorkspaceReliability(snapshot.incidents, snapshot.actionItems),
    [snapshot.incidents, snapshot.actionItems]
  )

  const scorecards = useMemo(
    () => computeServiceScorecards(snapshot.incidents, snapshot.actionItems),
    [snapshot.incidents, snapshot.actionItems]
  )

  const currentUserName = authUser?.name ?? (role === 'Lead' ? 'Maya Chen' : role === 'Exec' ? 'Elena Vance' : 'Alex Rivera')
  const currentUserId = authUser?.id ?? (role === 'Lead' ? 'demo-lead-maya' : 'demo-responder-alex')

  // Auth handlers
  const handleSignIn = async (email: string, password: string): Promise<string | null> => {
    const res = await signInWithAmplify(email, password)
    if (res.error || !res.user) return res.error ?? 'Sign in failed.'
    const loaded = await fetchAmplifyWorkspaceSnapshot(res.user)
    setAuthUser({ ...res.user, role: loaded.role })
    setRole(loaded.role)
    setSnapshot(loaded.snapshot)
    setSelectedIncidentId(loaded.snapshot.incidents[0]?.id ?? null)
    setMode('amplify-cloud')
    notify(`Signed in to AWS Amplify Gen 3 as ${res.user.email}.`)
    return null
  }

  const handleSignUp = async (email: string, password: string, name: string): Promise<string | null> => {
    const res = await signUpWithAmplify(email, password, name)
    if (res.error || !res.user) return res.error ?? 'Account creation failed.'
    const loaded = await fetchAmplifyWorkspaceSnapshot(res.user)
    setAuthUser({ ...res.user, role: loaded.role })
    setRole(loaded.role)
    setSnapshot(loaded.snapshot)
    setSelectedIncidentId(loaded.snapshot.incidents[0]?.id ?? null)
    setMode('amplify-cloud')
    notify(`Created Amplify account and provisioned RLS workspace "${loaded.snapshot.workspace.name}".`)
    return null
  }

  const handleSignOut = async () => {
    await signOutWithAmplify()
    setAuthUser(null)
    setMode('local-sandbox')
    const demo = loadSandboxSnapshot()
    setSnapshot(demo)
    setSelectedIncidentId(demo.incidents[0]?.id ?? null)
    setRole('Lead')
    notify('Signed out of Amplify Cloud. Returned to Local Sandbox.')
  }

  // Domain mutations
  const handleCreateIncident = async (input: CreateIncidentInput) => {
    const key = nextIncidentKey(snapshot.incidents.map((i) => i.incidentKey))
    if (mode === 'amplify-cloud') {
      const created = await createAmplifyIncident(snapshot.workspace.id, key, input)
      setSnapshot((prev) => ({
        ...prev,
        incidents: [created, ...prev.incidents],
      }))
      setSelectedIncidentId(created.id)
      setActiveTab('workspace')
      notify(`Declared ${created.incidentKey} in AWS Amplify Postgres.`)
      return
    }

    const nowIso = new Date().toISOString()
    const newId = Date.now()
    const createdIncident = {
      id: newId,
      workspaceId: snapshot.workspace.id,
      ownerId: currentUserId,
      incidentKey: key,
      title: input.title,
      service: input.service,
      severity: input.severity,
      status: 'Investigating' as const,
      commander: input.commander,
      customerImpact: input.customerImpact,
      rootCause: '',
      contributingFactors: [],
      detectedAt: nowIso,
      acknowledgedAt: nowIso,
      mitigatedAt: null,
      resolvedAt: null,
      slaTargetMinutes: input.slaTargetMinutes,
      createdAt: nowIso,
      updatedAt: nowIso,
    }
    const seedEvent = {
      id: newId + 1,
      incidentId: newId,
      workspaceId: snapshot.workspace.id,
      ownerId: currentUserId,
      eventType: 'Detection' as const,
      occurredAt: nowIso,
      author: input.commander,
      summary: `Declared ${input.severity} incident for ${input.service}: ${input.title}`,
      evidenceRef: `inc/${key.toLowerCase()}`,
      createdAt: nowIso,
    }
    const seedCheck = {
      id: newId + 2,
      incidentId: newId,
      workspaceId: snapshot.workspace.id,
      ownerId: currentUserId,
      stepLabel: 'Confirm external/internal status update and customer blast radius',
      category: 'Comms' as const,
      completed: false,
      verifiedBy: '',
      createdAt: nowIso,
    }
    commitSandbox((prev) => ({
      ...prev,
      incidents: [createdIncident, ...prev.incidents],
      timelineEvents: [...prev.timelineEvents, seedEvent],
      runbookChecks: [...prev.runbookChecks, seedCheck],
    }))
    setSelectedIncidentId(newId)
    setActiveTab('workspace')
    notify(`Declared ${key} (${input.severity}) with ${input.slaTargetMinutes}m mitigation SLA.`)
  }

  const handleUpdateIncidentStatus = async (incidentId: number, status: IncidentStatus) => {
    const nowIso = new Date().toISOString()
    const target = snapshot.incidents.find((i) => i.id === incidentId)
    if (!target) return

    const mitigatedAt =
      status === 'Investigating'
        ? null
        : target.mitigatedAt ?? (status === 'Mitigated' || status === 'Postmortem' || status === 'Resolved' ? nowIso : null)
    const resolvedAt = status === 'Resolved' ? target.resolvedAt ?? nowIso : null

    if (mode === 'amplify-cloud') {
      const updated = await updateAmplifyIncident(incidentId, { status, mitigatedAt, resolvedAt })
      setSnapshot((prev) => ({
        ...prev,
        incidents: prev.incidents.map((i) => (i.id === incidentId ? updated : i)),
      }))
    } else {
      commitSandbox((prev) => ({
        ...prev,
        incidents: prev.incidents.map((i) =>
          i.id === incidentId
            ? { ...i, status, mitigatedAt, resolvedAt, updatedAt: nowIso }
            : i
        ),
      }))
    }
    notify(`Updated ${target.incidentKey} lifecycle stage to ${status}.`)
  }

  const handleUpdateNarrative = async (
    incidentId: number,
    patch: { rootCause: string; customerImpact: string; contributingFactors: string[] }
  ) => {
    const nowIso = new Date().toISOString()
    if (mode === 'amplify-cloud') {
      const updated = await updateAmplifyIncident(incidentId, patch)
      setSnapshot((prev) => ({
        ...prev,
        incidents: prev.incidents.map((i) => (i.id === incidentId ? updated : i)),
      }))
    } else {
      commitSandbox((prev) => ({
        ...prev,
        incidents: prev.incidents.map((i) =>
          i.id === incidentId ? { ...i, ...patch, updatedAt: nowIso } : i
        ),
      }))
    }
    notify('Saved incident root cause and contributing factors.')
  }

  const handleApplyBlamelessRewrite = async (incidentId: number, rewrittenRootCause: string) => {
    const target = snapshot.incidents.find((i) => i.id === incidentId)
    if (!target) return
    await handleUpdateNarrative(incidentId, {
      rootCause: rewrittenRootCause,
      customerImpact: target.customerImpact,
      contributingFactors: target.contributingFactors,
    })
    notify(`Applied systemic blameless reframing to ${target.incidentKey}.`)
  }

  const handleAddTimelineEvent = async (input: CreateTimelineEventInput) => {
    const nowIso = input.occurredAt ?? new Date().toISOString()
    if (mode === 'amplify-cloud') {
      const created = await createAmplifyTimelineEvent(snapshot.workspace.id, {
        ...input,
        occurredAt: nowIso,
      })
      setSnapshot((prev) => ({
        ...prev,
        timelineEvents: [...prev.timelineEvents, created],
      }))
    } else {
      const created = {
        id: Date.now(),
        incidentId: input.incidentId,
        workspaceId: snapshot.workspace.id,
        ownerId: currentUserId,
        eventType: input.eventType,
        occurredAt: nowIso,
        author: input.author,
        summary: input.summary,
        evidenceRef: input.evidenceRef,
        createdAt: nowIso,
      }
      commitSandbox((prev) => ({
        ...prev,
        timelineEvents: [...prev.timelineEvents, created],
      }))
    }
    if (input.eventType === 'Mitigation') {
      await handleUpdateIncidentStatus(input.incidentId, 'Mitigated')
    } else if (input.eventType === 'Resolution') {
      await handleUpdateIncidentStatus(input.incidentId, 'Resolved')
    } else {
      notify(`Logged ${input.eventType} event to incident timeline.`)
    }
  }

  const handleAddActionItem = async (input: CreateActionItemInput) => {
    if (mode === 'amplify-cloud') {
      const created = await createAmplifyActionItem(snapshot.workspace.id, input)
      setSnapshot((prev) => ({
        ...prev,
        actionItems: [created, ...prev.actionItems],
      }))
    } else {
      const created = {
        id: Date.now(),
        incidentId: input.incidentId,
        workspaceId: snapshot.workspace.id,
        ownerId: currentUserId,
        title: input.title,
        assignee: input.assignee,
        priority: input.priority,
        status: 'Open' as const,
        dueAt: input.dueAt,
        escalated: false,
        runbookRef: input.runbookRef,
        createdAt: new Date().toISOString(),
      }
      commitSandbox((prev) => ({
        ...prev,
        actionItems: [created, ...prev.actionItems],
      }))
    }
    notify(`Assigned ${input.priority} action item to ${input.assignee}.`)
  }

  const handleUpdateActionStatus = async (actionId: number, status: ActionStatus) => {
    if (mode === 'amplify-cloud') {
      const updated = await updateAmplifyActionItem(actionId, { status })
      setSnapshot((prev) => ({
        ...prev,
        actionItems: prev.actionItems.map((a) => (a.id === actionId ? updated : a)),
      }))
    } else {
      commitSandbox((prev) => ({
        ...prev,
        actionItems: prev.actionItems.map((a) => (a.id === actionId ? { ...a, status } : a)),
      }))
    }
    notify(`Action item status updated to ${status}.`)
  }

  const handleToggleEscalation = async (actionId: number, escalated: boolean) => {
    if (mode === 'amplify-cloud') {
      const updated = await updateAmplifyActionItem(actionId, { escalated })
      setSnapshot((prev) => ({
        ...prev,
        actionItems: prev.actionItems.map((a) => (a.id === actionId ? updated : a)),
      }))
    } else {
      commitSandbox((prev) => ({
        ...prev,
        actionItems: prev.actionItems.map((a) => (a.id === actionId ? { ...a, escalated } : a)),
      }))
    }
    notify(escalated ? 'Escalated overdue action item for leadership review.' : 'Cleared escalation flag.')
  }

  const handleToggleRunbookCheck = async (checkId: number, completed: boolean) => {
    if (mode === 'amplify-cloud') {
      const updated = await toggleAmplifyRunbookCheck(checkId, completed, currentUserName)
      setSnapshot((prev) => ({
        ...prev,
        runbookChecks: prev.runbookChecks.map((c) => (c.id === checkId ? updated : c)),
      }))
    } else {
      commitSandbox((prev) => ({
        ...prev,
        runbookChecks: prev.runbookChecks.map((c) =>
          c.id === checkId ? { ...c, completed, verifiedBy: completed ? currentUserName : '' } : c
        ),
      }))
    }
  }

  const handleAddRunbookCheck = async (input: CreateRunbookCheckInput) => {
    if (mode === 'amplify-cloud') {
      const created = await createAmplifyRunbookCheck(snapshot.workspace.id, input)
      setSnapshot((prev) => ({
        ...prev,
        runbookChecks: [...prev.runbookChecks, created],
      }))
    } else {
      const created = {
        id: Date.now(),
        incidentId: input.incidentId,
        workspaceId: snapshot.workspace.id,
        ownerId: currentUserId,
        stepLabel: input.stepLabel,
        category: input.category,
        completed: false,
        verifiedBy: '',
        createdAt: new Date().toISOString(),
      }
      commitSandbox((prev) => ({
        ...prev,
        runbookChecks: [...prev.runbookChecks, created],
      }))
    }
    notify(`Added ${input.category} runbook gate.`)
  }

  const handleResetDemo = () => {
    const fresh = resetSandboxSnapshot()
    setSnapshot(fresh)
    setSelectedIncidentId(fresh.incidents[0]?.id ?? null)
    notify('Reset interactive sandbox dataset to defaults.')
  }

  const handleThemeToggle = () => {
    const next = toggleColorScheme()
    setEffectiveTheme(next.effective)
  }

  return (
    <div className="app-shell">
      <a href="#main-heading" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <Activity size={20} strokeWidth={2.5} />
          </div>
          <div>
            <div className="brand-title">
              <span>PulseBrief</span>
              <span className="badge badge-sev3">AWS Amplify Gen 3</span>
            </div>
            <div className="brand-sub">
              Workspace: <strong>{snapshot.workspace.name}</strong> • Async Postmortems &amp; SLA Drift Hub
            </div>
          </div>
        </div>

        <div className="topbar-controls">
          <span className={`mode-pill ${mode === 'amplify-cloud' ? 'cloud' : ''}`}>
            <span className="mode-dot" aria-hidden="true" />
            {checkingAuth
              ? 'Checking Amplify session…'
              : mode === 'amplify-cloud'
                ? 'Amplify Postgres Live'
                : 'Interactive Sandbox'}
          </span>

          {mode === 'local-sandbox' && (
            <div className="role-select-wrap">
              <label htmlFor="demo-role-select">Role:</label>
              <select
                id="demo-role-select"
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as WorkspaceRole
                  setRole(nextRole)
                  notify(`Switched preview RBAC role to ${nextRole}.`)
                }}
              >
                <option value="Responder">Responder</option>
                <option value="Lead">Lead (IC)</option>
                <option value="Exec">Exec</option>
              </select>
            </div>
          )}

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setAuthDialogOpen(true)}
          >
            <Lock size={14} aria-hidden="true" />
            {authUser ? authUser.name.split(' ')[0] : backendConfig.isConfigured ? 'Sign In' : 'Cloud Auth'}
          </button>

          {mode === 'local-sandbox' && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleResetDemo}
              aria-label="Reset demo workspace data"
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reset
            </button>
          )}

          <button
            type="button"
            className="btn btn-sm"
            onClick={handleThemeToggle}
            aria-label={effectiveTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {effectiveTheme === 'dark' ? (
              <Sun size={15} aria-hidden="true" />
            ) : (
              <Moon size={15} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      <nav className="primary-nav" aria-label="Primary">
        <ul className="nav-list">
          <li>
            <button
              type="button"
              className="nav-btn"
              aria-current={activeTab === 'board' ? 'page' : undefined}
              onClick={() => setActiveTab('board')}
            >
              <Layers size={16} aria-hidden="true" />
              Command Board
              <span className="nav-badge tabular">{snapshot.incidents.length}</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              className="nav-btn"
              aria-current={activeTab === 'workspace' ? 'page' : undefined}
              onClick={() => setActiveTab('workspace')}
            >
              <Activity size={16} aria-hidden="true" />
              Timeline &amp; Runbook
            </button>
          </li>
          <li>
            <button
              type="button"
              className="nav-btn"
              aria-current={activeTab === 'postmortem' ? 'page' : undefined}
              onClick={() => setActiveTab('postmortem')}
            >
              <FileText size={16} aria-hidden="true" />
              Postmortem Studio
            </button>
          </li>
          <li>
            <button
              type="button"
              className="nav-btn"
              aria-current={activeTab === 'actions' ? 'page' : undefined}
              onClick={() => setActiveTab('actions')}
            >
              <CheckSquare size={16} aria-hidden="true" />
              Action SLA Tracker
              <span
                className={`nav-badge tabular ${summary.overdueActionsCount > 0 ? 'alert' : ''}`}
              >
                {summary.overdueActionsCount} overdue
              </span>
            </button>
          </li>
          <li>
            <button
              type="button"
              className="nav-btn"
              aria-current={activeTab === 'exec' ? 'page' : undefined}
              onClick={() => setActiveTab('exec')}
            >
              <BarChart3 size={16} aria-hidden="true" />
              Exec Readiness &amp; RLS
            </button>
          </li>
        </ul>
      </nav>

      <main className="main-content">
        {activeTab === 'board' && (
          <CommandBoardView
            incidents={snapshot.incidents}
            selectedIncidentId={selectedIncident?.id ?? null}
            summary={summary}
            onSelectIncident={(id, targetTab) => {
              setSelectedIncidentId(id)
              setActiveTab(targetTab)
            }}
            onOpenDeclareDialog={() => setDeclareOpen(true)}
          />
        )}

        {activeTab === 'workspace' && (
          <IncidentWorkspaceView
            incidents={snapshot.incidents}
            selectedIncident={selectedIncident}
            timelineEvents={snapshot.timelineEvents}
            actionItems={snapshot.actionItems}
            runbookChecks={snapshot.runbookChecks}
            role={role}
            currentUserId={currentUserId}
            currentUserName={currentUserName}
            onSelectIncident={setSelectedIncidentId}
            onUpdateStatus={handleUpdateIncidentStatus}
            onUpdateNarrative={handleUpdateNarrative}
            onAddTimelineEvent={handleAddTimelineEvent}
            onAddActionItem={handleAddActionItem}
            onToggleRunbookCheck={handleToggleRunbookCheck}
            onAddRunbookCheck={handleAddRunbookCheck}
            onOpenPostmortem={() => setActiveTab('postmortem')}
          />
        )}

        {activeTab === 'postmortem' && (
          <PostmortemStudioView
            incidents={snapshot.incidents}
            selectedIncident={selectedIncident}
            timelineEvents={snapshot.timelineEvents}
            actionItems={snapshot.actionItems}
            runbookChecks={snapshot.runbookChecks}
            onSelectIncident={setSelectedIncidentId}
            onApplyBlamelessRewrite={handleApplyBlamelessRewrite}
            onNotify={notify}
          />
        )}

        {activeTab === 'actions' && (
          <ActionTrackerView
            incidents={snapshot.incidents}
            actionItems={snapshot.actionItems}
            role={role}
            onUpdateStatus={handleUpdateActionStatus}
            onToggleEscalation={handleToggleEscalation}
          />
        )}

        {activeTab === 'exec' && (
          <ExecDashboardView
            incidents={snapshot.incidents}
            summary={summary}
            scorecards={scorecards}
            mode={mode}
            role={role}
            onOpenAuthDialog={() => setAuthDialogOpen(true)}
          />
        )}
      </main>

      <footer className="app-footer">
        <span>
          <strong>PulseBrief</strong> — Built for AWS Amplify Your Ideas (<code>#workplace-efficiency</code>) on AWS Amplify Gen 3
        </span>
        <span>Managed PostgreSQL 17 • Better Auth • Row-Level Security • Basic Plan ($0/mo)</span>
      </footer>

      <DeclareIncidentDialog
        open={declareOpen}
        defaultCommander={currentUserName}
        onClose={() => setDeclareOpen(false)}
        onSubmit={handleCreateIncident}
      />

      <AuthDialog
        open={authDialogOpen}
        user={authUser}
        onClose={() => setAuthDialogOpen(false)}
        onSignIn={handleSignIn}
        onSignUp={handleSignUp}
        onSignOut={handleSignOut}
      />

      {/* Centralized polite status region */}
      <div aria-live="polite" className="visually-hidden">
        {toastMessage}
      </div>
      {toastMessage && (
        <div className="toast-bar" aria-hidden="true">
          {toastMessage}
        </div>
      )}
    </div>
  )
}

export default App
