import { useId, useState, type FormEvent } from 'react'
import { CheckSquare, FileText, Plus, ShieldCheck } from 'lucide-react'
import {
  computeIncidentMetrics,
  formatDrift,
  formatDurationMinutes,
} from '../lib/analytics'
import { lintBlamelessLanguage } from '../lib/postmortem'
import { canPerformAction } from '../lib/rbac'
import type {
  ActionItem,
  ActionPriority,
  CreateActionItemInput,
  CreateRunbookCheckInput,
  CreateTimelineEventInput,
  Incident,
  IncidentStatus,
  RunbookCategory,
  RunbookCheck,
  TimelineEvent,
  TimelineEventType,
  WorkspaceRole,
} from '../types'
import { severityBadgeClass, statusBadgeClass } from './CommandBoardView'

interface IncidentWorkspaceViewProps {
  incidents: Incident[]
  selectedIncident: Incident | null
  timelineEvents: TimelineEvent[]
  actionItems: ActionItem[]
  runbookChecks: RunbookCheck[]
  role: WorkspaceRole
  currentUserId: string
  currentUserName: string
  onSelectIncident: (id: number) => void
  onUpdateStatus: (incidentId: number, status: IncidentStatus) => Promise<void>
  onUpdateNarrative: (
    incidentId: number,
    patch: { rootCause: string; customerImpact: string; contributingFactors: string[] }
  ) => Promise<void>
  onAddTimelineEvent: (input: CreateTimelineEventInput) => Promise<void>
  onAddActionItem: (input: CreateActionItemInput) => Promise<void>
  onToggleRunbookCheck: (checkId: number, completed: boolean) => Promise<void>
  onAddRunbookCheck: (input: CreateRunbookCheckInput) => Promise<void>
  onOpenPostmortem: () => void
}

const STATUS_ORDER: IncidentStatus[] = ['Investigating', 'Mitigated', 'Postmortem', 'Resolved']

export function IncidentWorkspaceView({
  incidents,
  selectedIncident,
  timelineEvents,
  actionItems,
  runbookChecks,
  role,
  currentUserId,
  currentUserName,
  onSelectIncident,
  onUpdateStatus,
  onUpdateNarrative,
  onAddTimelineEvent,
  onAddActionItem,
  onToggleRunbookCheck,
  onAddRunbookCheck,
  onOpenPostmortem,
}: IncidentWorkspaceViewProps) {
  const idPrefix = useId()

  // Timeline form state
  const [eventType, setEventType] = useState<TimelineEventType>('Triage')
  const [eventSummary, setEventSummary] = useState('')
  const [evidenceRef, setEvidenceRef] = useState('')

  // Narrative draft state keyed per incident
  const [editingNarrativeFor, setEditingNarrativeFor] = useState<number | null>(null)
  const [rootCauseDraft, setRootCauseDraft] = useState('')
  const [impactDraft, setImpactDraft] = useState('')
  const [newFactor, setNewFactor] = useState('')

  // Runbook add state
  const [stepLabel, setStepLabel] = useState('')
  const [stepCategory, setStepCategory] = useState<RunbookCategory>('Verification')

  // Quick action item state
  const [actionTitle, setActionTitle] = useState('')
  const [actionAssignee, setActionAssignee] = useState(currentUserName)
  const [actionPriority, setActionPriority] = useState<ActionPriority>('P1')
  const [actionDueDays, setActionDueDays] = useState(3)

  if (!selectedIncident) {
    return (
      <section className="panel">
        <h1 id="main-heading" tabIndex={-1}>
          Incident Workspace
        </h1>
        <p>Select or declare an incident on the Command Board to open its timeline and runbook.</p>
      </section>
    )
  }

  const metrics = computeIncidentMetrics(selectedIncident)
  const incEvents = timelineEvents
    .filter((e) => e.incidentId === selectedIncident.id)
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))
  const incActions = actionItems.filter((a) => a.incidentId === selectedIncident.id)
  const incChecks = runbookChecks.filter((c) => c.incidentId === selectedIncident.id)

  const isOwner = selectedIncident.ownerId === currentUserId
  const canChangeStatus = canPerformAction(role, 'changeIncidentStatus', { isRecordOwner: isOwner })
  const canEditNarrative = canPerformAction(role, 'editIncidentNarrative', { isRecordOwner: isOwner })

  const activeRootCause =
    editingNarrativeFor === selectedIncident.id ? rootCauseDraft : selectedIncident.rootCause
  const activeImpact =
    editingNarrativeFor === selectedIncident.id ? impactDraft : selectedIncident.customerImpact

  const startEditingNarrative = () => {
    setEditingNarrativeFor(selectedIncident.id)
    setRootCauseDraft(selectedIncident.rootCause)
    setImpactDraft(selectedIncident.customerImpact)
  }

  const handleSaveNarrative = async (e: FormEvent) => {
    e.preventDefault()
    await onUpdateNarrative(selectedIncident.id, {
      rootCause: activeRootCause.trim(),
      customerImpact: activeImpact.trim(),
      contributingFactors: selectedIncident.contributingFactors,
    })
    setEditingNarrativeFor(null)
  }

  const handleAddFactor = async (e: FormEvent) => {
    e.preventDefault()
    const clean = newFactor.trim()
    if (clean.length < 3) return
    await onUpdateNarrative(selectedIncident.id, {
      rootCause: selectedIncident.rootCause,
      customerImpact: selectedIncident.customerImpact,
      contributingFactors: [...selectedIncident.contributingFactors, clean],
    })
    setNewFactor('')
  }

  const handleTimelineSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (eventSummary.trim().length < 3) return
    await onAddTimelineEvent({
      incidentId: selectedIncident.id,
      eventType,
      author: currentUserName,
      summary: eventSummary.trim(),
      evidenceRef: evidenceRef.trim(),
    })
    setEventSummary('')
    setEvidenceRef('')
  }

  const handleRunbookSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (stepLabel.trim().length < 3) return
    await onAddRunbookCheck({
      incidentId: selectedIncident.id,
      stepLabel: stepLabel.trim(),
      category: stepCategory,
    })
    setStepLabel('')
  }

  const handleQuickActionSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (actionTitle.trim().length < 4) return
    const dueIso = new Date(Date.now() + actionDueDays * 86400000).toISOString()
    await onAddActionItem({
      incidentId: selectedIncident.id,
      title: actionTitle.trim(),
      assignee: actionAssignee.trim() || currentUserName,
      priority: actionPriority,
      dueAt: dueIso,
      runbookRef: `RB-${selectedIncident.service.toUpperCase().slice(0, 8)}`,
    })
    setActionTitle('')
  }

  const lintIssues = lintBlamelessLanguage(`${selectedIncident.rootCause} ${selectedIncident.customerImpact}`)
  const completedCount = incChecks.filter((c) => c.completed).length

  return (
    <>
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
              {selectedIncident.incidentKey}
            </span>
            <span className={severityBadgeClass(selectedIncident.severity)}>
              {selectedIncident.severity}
            </span>
            <span className={statusBadgeClass(selectedIncident.status)}>
              {selectedIncident.status}
            </span>
            <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              {selectedIncident.service}
            </span>
          </div>
          <h1 id="main-heading" tabIndex={-1}>
            {selectedIncident.title}
          </h1>
          <p>
            Incident Commander: <strong>{selectedIncident.commander}</strong> • Mitigation SLA:{' '}
            <strong>{formatDurationMinutes(selectedIncident.slaTargetMinutes)}</strong>
          </p>
        </div>

        <div className="header-actions">
          <label htmlFor={`${idPrefix}-inc-select`} className="visually-hidden">
            Switch active incident
          </label>
          <select
            id={`${idPrefix}-inc-select`}
            className="select-input"
            value={selectedIncident.id}
            onChange={(e) => {
              setEditingNarrativeFor(null)
              onSelectIncident(Number(e.target.value))
            }}
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.incidentKey} — {inc.service} ({inc.severity})
              </option>
            ))}
          </select>

          <button type="button" className="btn btn-primary" onClick={onOpenPostmortem}>
            <FileText size={16} aria-hidden="true" />
            Compile Postmortem
          </button>
        </div>
      </div>

      {/* Live SLA & Lifecycle Bar */}
      <section className="panel" aria-label="SLA telemetry and status controls">
        <div className="kpi-grid" style={{ marginBottom: 16 }}>
          <div className="kpi-card" style={{ background: 'var(--bg-surface-subtle)' }}>
            <div className="kpi-label">MTTD (Ack)</div>
            <div className="kpi-value tabular">{formatDurationMinutes(metrics.mttdMinutes)}</div>
          </div>
          <div className="kpi-card" style={{ background: 'var(--bg-surface-subtle)' }}>
            <div className="kpi-label">MTTM (Mitigate)</div>
            <div className="kpi-value tabular">{formatDurationMinutes(metrics.mttmMinutes)}</div>
          </div>
          <div className="kpi-card" style={{ background: 'var(--bg-surface-subtle)' }}>
            <div className="kpi-label">SLA Drift</div>
            <div
              className="kpi-value tabular"
              style={{
                fontSize: '1.25rem',
                color:
                  metrics.slaStatus === 'breached'
                    ? 'var(--danger)'
                    : metrics.slaStatus === 'at-risk'
                      ? 'var(--warning)'
                      : 'var(--success)',
              }}
            >
              {formatDrift(metrics.slaDriftMinutes)}
            </div>
          </div>
          <div className="kpi-card" style={{ background: 'var(--bg-surface-subtle)' }}>
            <div className="kpi-label">Risk Score</div>
            <div className="kpi-value tabular">{metrics.riskScore}/100</div>
          </div>
        </div>

        <div className="status-banner">
          <div>
            <strong>Lifecycle Stage:</strong>{' '}
            {canChangeStatus
              ? `As ${role}, you can advance or reopen this incident's stage (automatically timestamps mitigation/resolution clocks).`
              : `Role "${role}" is read-only for lifecycle transitions (switch to Lead or Exec to advance stage).`}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {STATUS_ORDER.map((stage) => (
              <button
                key={stage}
                type="button"
                className={`btn btn-sm ${selectedIncident.status === stage ? 'btn-primary' : ''}`}
                disabled={!canChangeStatus || selectedIncident.status === stage}
                onClick={() => onUpdateStatus(selectedIncident.id, stage)}
              >
                {stage}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="split-grid">
        {/* Left Column: Chronological Timeline Builder */}
        <section className="panel" aria-labelledby="timeline-heading">
          <div className="panel-header">
            <div>
              <h2 id="timeline-heading">Chronological Evidence Timeline ({incEvents.length})</h2>
              <p className="panel-subtitle">
                Append structured events with trace IDs, PR links, or alarm IDs; Mitigation and Resolution entries automatically sync SLA clocks.
              </p>
            </div>
          </div>

          <ol className="timeline-list" style={{ marginBottom: 18 }}>
            {incEvents.map((evt) => (
              <li key={evt.id} className={`timeline-item phase-${evt.eventType}`}>
                <div className="timeline-meta">
                  <span className="badge badge-sev4">{evt.eventType}</span>
                  <span className="mono tabular">
                    {evt.occurredAt.replace('T', ' ').slice(0, 16)} UTC
                  </span>
                  <span>by <strong>{evt.author}</strong></span>
                  {evt.evidenceRef && <span className="evidence-chip">{evt.evidenceRef}</span>}
                </div>
                <div style={{ fontSize: '0.9rem' }}>{evt.summary}</div>
              </li>
            ))}
          </ol>

          <form className="form-stack" onSubmit={handleTimelineSubmit}>
            <h3 style={{ margin: '6px 0 0', fontSize: '0.95rem' }}>Log Timeline Event</h3>
            <div className="form-row-2">
              <div className="field">
                <label htmlFor={`${idPrefix}-evt-type`}>Phase</label>
                <select
                  id={`${idPrefix}-evt-type`}
                  className="select-input"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as TimelineEventType)}
                >
                  <option value="Detection">Detection</option>
                  <option value="Triage">Triage</option>
                  <option value="Communication">Communication</option>
                  <option value="RootCause">RootCause</option>
                  <option value="Mitigation">Mitigation</option>
                  <option value="Resolution">Resolution</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor={`${idPrefix}-evt-ref`}>Evidence ref (optional)</label>
                <input
                  id={`${idPrefix}-evt-ref`}
                  type="text"
                  className="text-input mono"
                  placeholder="pr/service#142 or trace-id:a9f2"
                  value={evidenceRef}
                  onChange={(e) => setEvidenceRef(e.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor={`${idPrefix}-evt-summary`}>Event observation</label>
              <span id={`${idPrefix}-evt-summary-hint`} className="field-hint">
                Factual, blameless note recorded with UTC timestamp.
              </span>
              <textarea
                id={`${idPrefix}-evt-summary`}
                className="textarea-input"
                required
                minLength={3}
                aria-describedby={`${idPrefix}-evt-summary-hint`}
                placeholder="e.g. Rolled back feature flag webhook_batch_v2; queue depth started dropping at 120 msg/s."
                value={eventSummary}
                onChange={(e) => setEventSummary(e.target.value)}
              />
              <div className="error-msg">Enter at least 3 characters describing the event.</div>
            </div>
            <div>
              <button type="submit" className="btn btn-primary">
                <Plus size={15} aria-hidden="true" />
                Append Timeline Event
              </button>
            </div>
          </form>
        </section>

        {/* Right Column: Root Cause, Runbook Verification & Follow-up Action */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="panel" aria-labelledby="rca-heading">
            <div className="panel-header">
              <div>
                <h2 id="rca-heading">Root Cause &amp; Contributing Factors</h2>
                <p className="panel-subtitle">
                  {lintIssues.length > 0
                    ? `${lintIssues.length} blame-language alert(s) detected — review in Postmortem Studio.`
                    : 'Blameless narrative check passed.'}
                </p>
              </div>
              {canEditNarrative && editingNarrativeFor !== selectedIncident.id && (
                <button type="button" className="btn btn-sm" onClick={startEditingNarrative}>
                  Edit Narrative
                </button>
              )}
            </div>

            {editingNarrativeFor === selectedIncident.id ? (
              <form className="form-stack" onSubmit={handleSaveNarrative}>
                <div className="field">
                  <label htmlFor={`${idPrefix}-impact-edit`}>Customer impact</label>
                  <textarea
                    id={`${idPrefix}-impact-edit`}
                    className="textarea-input"
                    required
                    value={activeImpact}
                    onChange={(e) => setImpactDraft(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`${idPrefix}-rca-edit`}>Systemic root cause</label>
                  <textarea
                    id={`${idPrefix}-rca-edit`}
                    className="textarea-input"
                    required
                    value={activeRootCause}
                    onChange={(e) => setRootCauseDraft(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" className="btn btn-sm btn-primary">
                    Save Narrative
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setEditingNarrativeFor(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.88rem' }}>
                <div>
                  <strong>Customer Impact:</strong>{' '}
                  <span style={{ color: 'var(--text-secondary)' }}>{selectedIncident.customerImpact}</span>
                </div>
                <div>
                  <strong>Root Cause:</strong>{' '}
                  <span style={{ color: 'var(--text-secondary)' }}>{selectedIncident.rootCause || 'Investigation in progress.'}</span>
                </div>
              </div>
            )}

            <hr style={{ border: 'none', borderTop: '1px solid var(--border-subtle)', margin: '14px 0' }} />

            <h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>Contributing Factors</h3>
            <ul style={{ margin: '0 0 12px', paddingLeft: 18, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              {selectedIncident.contributingFactors.map((factor, idx) => (
                <li key={idx} style={{ marginBottom: 4 }}>
                  {factor}
                </li>
              ))}
            </ul>
            {canEditNarrative && (
              <form onSubmit={handleAddFactor} style={{ display: 'flex', gap: 8 }}>
                <label htmlFor={`${idPrefix}-factor`} className="visually-hidden">
                  Add contributing factor
                </label>
                <input
                  id={`${idPrefix}-factor`}
                  type="text"
                  className="text-input"
                  style={{ flex: 1 }}
                  placeholder="Add systemic contributing factor…"
                  value={newFactor}
                  onChange={(e) => setNewFactor(e.target.value)}
                />
                <button type="submit" className="btn btn-sm">
                  Add
                </button>
              </form>
            )}
          </section>

          <section className="panel" aria-labelledby="runbook-heading">
            <div className="panel-header">
              <div>
                <h2 id="runbook-heading" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ShieldCheck size={17} aria-hidden="true" />
                  Runbook Gates ({completedCount}/{incChecks.length})
                </h2>
              </div>
            </div>

            <div className="check-list" style={{ marginBottom: 14 }}>
              {incChecks.map((check) => {
                const checkboxId = `${idPrefix}-chk-${check.id}`
                return (
                  <div key={check.id} className="check-row">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={check.completed}
                      onChange={(e) => onToggleRunbookCheck(check.id, e.target.checked)}
                    />
                    <div style={{ flex: 1 }}>
                      <label
                        htmlFor={checkboxId}
                        className={check.completed ? 'check-done' : ''}
                        style={{ fontSize: '0.86rem', fontWeight: 550, cursor: 'pointer' }}
                      >
                        <span className="badge badge-sev4" style={{ marginRight: 6 }}>
                          {check.category}
                        </span>
                        {check.stepLabel}
                      </label>
                      {check.verifiedBy && (
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                          Verified by {check.verifiedBy}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <form onSubmit={handleRunbookSubmit} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <label htmlFor={`${idPrefix}-rb-cat`} className="visually-hidden">
                Runbook step category
              </label>
              <select
                id={`${idPrefix}-rb-cat`}
                className="select-input"
                value={stepCategory}
                onChange={(e) => setStepCategory(e.target.value as RunbookCategory)}
              >
                <option value="Containment">Containment</option>
                <option value="Verification">Verification</option>
                <option value="Comms">Comms</option>
                <option value="Postmortem">Postmortem</option>
              </select>
              <label htmlFor={`${idPrefix}-rb-label`} className="visually-hidden">
                New runbook verification step
              </label>
              <input
                id={`${idPrefix}-rb-label`}
                type="text"
                className="text-input"
                style={{ flex: 1, minWidth: 160 }}
                placeholder="Add runbook gate…"
                value={stepLabel}
                onChange={(e) => setStepLabel(e.target.value)}
              />
              <button type="submit" className="btn btn-sm">
                Add Gate
              </button>
            </form>
          </section>

          <section className="panel" aria-labelledby="quick-action-heading">
            <div className="panel-header">
              <div>
                <h2 id="quick-action-heading" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckSquare size={17} aria-hidden="true" />
                  Follow-Up Actions ({incActions.length})
                </h2>
              </div>
            </div>
            <form className="form-stack" onSubmit={handleQuickActionSubmit}>
              <div className="field">
                <label htmlFor={`${idPrefix}-act-title`}>Preventive engineering action</label>
                <input
                  id={`${idPrefix}-act-title`}
                  type="text"
                  className="text-input"
                  required
                  minLength={4}
                  placeholder="e.g. Add circuit breaker on partner TLS errors"
                  value={actionTitle}
                  onChange={(e) => setActionTitle(e.target.value)}
                />
              </div>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor={`${idPrefix}-act-owner`}>Assignee</label>
                  <input
                    id={`${idPrefix}-act-owner`}
                    type="text"
                    className="text-input"
                    required
                    value={actionAssignee}
                    onChange={(e) => setActionAssignee(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`${idPrefix}-act-prio`}>Priority &amp; SLA</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select
                      id={`${idPrefix}-act-prio`}
                      className="select-input"
                      value={actionPriority}
                      onChange={(e) => setActionPriority(e.target.value as ActionPriority)}
                    >
                      <option value="P0">P0</option>
                      <option value="P1">P1</option>
                      <option value="P2">P2</option>
                    </select>
                    <input
                      aria-label="Due in days"
                      type="number"
                      min={1}
                      max={60}
                      className="text-input tabular"
                      style={{ width: 82 }}
                      value={actionDueDays}
                      onChange={(e) => setActionDueDays(Math.max(1, Number(e.target.value) || 3))}
                    />
                  </div>
                </div>
              </div>
              <div>
                <button type="submit" className="btn btn-sm btn-primary">
                  <Plus size={14} aria-hidden="true" />
                  Assign Action Item
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </>
  )
}
