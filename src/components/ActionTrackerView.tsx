import { useMemo, useState } from 'react'
import { ArrowUpRight, ShieldAlert } from 'lucide-react'
import { computeActionSlaState } from '../lib/analytics'
import { canPerformAction } from '../lib/rbac'
import type { ActionItem, ActionPriority, ActionStatus, Incident, WorkspaceRole } from '../types'

interface ActionTrackerViewProps {
  incidents: Incident[]
  actionItems: ActionItem[]
  role: WorkspaceRole
  onUpdateStatus: (actionId: number, status: ActionStatus) => Promise<void>
  onToggleEscalation: (actionId: number, escalated: boolean) => Promise<void>
}

export function ActionTrackerView({
  incidents,
  actionItems,
  role,
  onUpdateStatus,
  onToggleEscalation,
}: ActionTrackerViewProps) {
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | ActionPriority>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | ActionStatus>('ALL')
  const [onlyBreaching, setOnlyBreaching] = useState(false)

  const incidentById = useMemo(
    () => new Map<number, Incident>(incidents.map((i) => [i.id, i])),
    [incidents]
  )

  const canEscalate = canPerformAction(role, 'escalateAction')

  const filtered = useMemo(() => {
    return actionItems.filter((item) => {
      if (priorityFilter !== 'ALL' && item.priority !== priorityFilter) return false
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false
      if (onlyBreaching) {
        const sla = computeActionSlaState(item)
        if (!sla.isOverdue && !sla.isDueSoon && !item.escalated) return false
      }
      return true
    })
  }, [actionItems, priorityFilter, statusFilter, onlyBreaching])

  return (
    <>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Action-Item SLA Escalation Tracker
          </h1>
          <p>
            Prevent postmortem follow-ups from rotting in backlogs with deterministic due-date drift and role-gated escalation.
          </p>
        </div>
      </div>

      <section className="panel" aria-labelledby="actions-table-title">
        <div className="panel-header">
          <div>
            <h2 id="actions-table-title">Owned Preventive Engineering Actions</h2>
            <p className="panel-subtitle">
              {canEscalate
                ? `Role "${role}" can escalate overdue P0/P1 items to Lead or Executive leadership.`
                : `Role "${role}" can update status; switch to Lead or Exec to trigger SLA escalations.`}
            </p>
          </div>
        </div>

        <div className="toolbar">
          <label htmlFor="act-prio-filter" className="visually-hidden">
            Filter actions by priority
          </label>
          <select
            id="act-prio-filter"
            className="select-input"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | ActionPriority)}
          >
            <option value="ALL">All priorities</option>
            <option value="P0">P0 — Blocking</option>
            <option value="P1">P1 — High</option>
            <option value="P2">P2 — Standard</option>
          </select>

          <label htmlFor="act-status-filter" className="visually-hidden">
            Filter actions by status
          </label>
          <select
            id="act-status-filter"
            className="select-input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ActionStatus)}
          >
            <option value="ALL">All statuses</option>
            <option value="Open">Open</option>
            <option value="InProgress">InProgress</option>
            <option value="Blocked">Blocked</option>
            <option value="Done">Done</option>
          </select>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={onlyBreaching}
              onChange={(e) => setOnlyBreaching(e.target.checked)}
            />
            Show SLA at-risk / overdue only
          </label>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="actions-table-caption"
          className="table-wrapper"
        >
          <table className="data-table">
            <caption id="actions-table-caption">
              {filtered.length} action item(s) across {incidents.length} tracked incidents
            </caption>
            <thead>
              <tr>
                <th scope="col">Action Item</th>
                <th scope="col">Incident</th>
                <th scope="col">Priority</th>
                <th scope="col">Owner</th>
                <th scope="col">SLA Clock</th>
                <th scope="col">Status</th>
                <th scope="col">Escalation</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const inc = incidentById.get(item.incidentId)
                const sla = computeActionSlaState(item)
                return (
                  <tr key={item.id}>
                    <th scope="row">
                      <div>{item.title}</div>
                      {item.runbookRef && (
                        <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                          {item.runbookRef}
                        </span>
                      )}
                    </th>
                    <td data-label="Incident">
                      <span className="mono" style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent)' }}>
                        {inc?.incidentKey ?? `#${item.incidentId}`}
                      </span>
                    </td>
                    <td data-label="Priority">
                      <span
                        className={`badge ${
                          item.priority === 'P0'
                            ? 'badge-sev1'
                            : item.priority === 'P1'
                              ? 'badge-sev2'
                              : 'badge-sev3'
                        }`}
                      >
                        {item.priority}
                      </span>
                    </td>
                    <td data-label="Owner">{item.assignee}</td>
                    <td data-label="SLA Clock" className="tabular">
                      <span
                        className={`badge ${
                          item.status === 'Done'
                            ? 'badge-ok'
                            : sla.isOverdue
                              ? 'badge-sev1'
                              : sla.isDueSoon
                                ? 'badge-sev2'
                                : 'badge-sev4'
                        }`}
                      >
                        {sla.statusLabel}
                      </span>
                    </td>
                    <td data-label="Status">
                      <label htmlFor={`status-${item.id}`} className="visually-hidden">
                        Status for {item.title}
                      </label>
                      <select
                        id={`status-${item.id}`}
                        className="select-input"
                        style={{ minBlockSize: 32, padding: '3px 8px', fontSize: '0.8rem' }}
                        value={item.status}
                        onChange={(e) => onUpdateStatus(item.id, e.target.value as ActionStatus)}
                      >
                        <option value="Open">Open</option>
                        <option value="InProgress">InProgress</option>
                        <option value="Blocked">Blocked</option>
                        <option value="Done">Done</option>
                      </select>
                    </td>
                    <td data-label="Escalation">
                      {item.status === 'Done' ? (
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Closed</span>
                      ) : item.escalated ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          disabled={!canEscalate}
                          onClick={() => onToggleEscalation(item.id, false)}
                          aria-label={`De-escalate ${item.title}`}
                        >
                          <ShieldAlert size={13} aria-hidden="true" />
                          Escalated ({sla.escalationTarget})
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={!canEscalate}
                          onClick={() => onToggleEscalation(item.id, true)}
                          aria-label={`Escalate ${item.title} to ${sla.escalationTarget}`}
                        >
                          <ArrowUpRight size={13} aria-hidden="true" />
                          Escalate → {sla.escalationTarget}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
