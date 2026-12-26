import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, FileText, Plus, ShieldAlert } from 'lucide-react'
import {
  computeIncidentMetrics,
  formatDrift,
  formatDurationMinutes,
} from '../lib/analytics'
import type {
  Incident,
  IncidentStatus,
  Severity,
  WorkspaceReliabilitySummary,
} from '../types'

interface CommandBoardViewProps {
  incidents: Incident[]
  selectedIncidentId: number | null
  summary: WorkspaceReliabilitySummary
  onSelectIncident: (id: number, targetTab: 'workspace' | 'postmortem') => void
  onOpenDeclareDialog: () => void
}

export function severityBadgeClass(severity: Severity): string {
  switch (severity) {
    case 'SEV-1':
      return 'badge badge-sev1'
    case 'SEV-2':
      return 'badge badge-sev2'
    case 'SEV-3':
      return 'badge badge-sev3'
    case 'SEV-4':
      return 'badge badge-sev4'
  }
}

export function statusBadgeClass(status: IncidentStatus): string {
  switch (status) {
    case 'Investigating':
      return 'badge badge-sev1'
    case 'Mitigated':
      return 'badge badge-sev2'
    case 'Postmortem':
      return 'badge badge-sev3'
    case 'Resolved':
      return 'badge badge-ok'
  }
}

export function CommandBoardView({
  incidents,
  selectedIncidentId,
  summary,
  onSelectIncident,
  onOpenDeclareDialog,
}: CommandBoardViewProps) {
  const [query, setQuery] = useState('')
  const [severityFilter, setSeverityFilter] = useState<'ALL' | Severity>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | IncidentStatus>('ALL')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return incidents.filter((inc) => {
      if (severityFilter !== 'ALL' && inc.severity !== severityFilter) return false
      if (statusFilter !== 'ALL' && inc.status !== statusFilter) return false
      if (!q) return true
      return (
        inc.incidentKey.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.service.toLowerCase().includes(q) ||
        inc.commander.toLowerCase().includes(q)
      )
    })
  }, [incidents, query, severityFilter, statusFilter])

  return (
    <>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Incident Command Board
          </h1>
          <p>
            Track live mitigation SLA budgets, MTTD/MTTR telemetry, and postmortem handoffs asynchronously.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-primary" onClick={onOpenDeclareDialog}>
            <Plus size={16} aria-hidden="true" />
            Declare Incident
          </button>
        </div>
      </div>

      <section aria-label="Workspace reliability metrics" className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Active Incidents</span>
            <ShieldAlert size={16} aria-hidden="true" />
          </div>
          <div className="kpi-value tabular">{summary.activeIncidents}</div>
          <div className="kpi-foot">
            {summary.resolvedIncidents} resolved of {summary.totalIncidents} total tracked
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Avg MTTR / MTTD</span>
            <Clock size={16} aria-hidden="true" />
          </div>
          <div className="kpi-value tabular">
            {formatDurationMinutes(summary.avgMttrMinutes)}
          </div>
          <div className="kpi-foot tabular">
            Avg MTTD: {formatDurationMinutes(summary.avgMttdMinutes)} • Avg MTTM:{' '}
            {formatDurationMinutes(summary.avgMttmMinutes)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>SLA Compliance</span>
            <CheckCircle2 size={16} aria-hidden="true" />
          </div>
          <div className="kpi-value tabular">{summary.slaCompliancePercent}%</div>
          <div className="kpi-foot">
            {summary.slaBreachedCount} incident{summary.slaBreachedCount === 1 ? '' : 's'} drifted over mitigation SLA
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Overdue Actions</span>
            <AlertTriangle size={16} aria-hidden="true" />
          </div>
          <div className="kpi-value tabular">{summary.overdueActionsCount}</div>
          <div className="kpi-foot">
            {summary.openP0ActionsCount} open P0 • {summary.escalatedActionsCount} escalated
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="incident-board-title">
        <div className="panel-header">
          <div>
            <h2 id="incident-board-title">Active &amp; Recent Incidents</h2>
            <p className="panel-subtitle">
              Select any incident to log timeline evidence, verify runbook gates, or compile its blameless postmortem.
            </p>
          </div>
        </div>

        <div className="toolbar">
          <label htmlFor="incident-search" className="visually-hidden">
            Search incidents by ID, title, service, or commander
          </label>
          <input
            id="incident-search"
            type="search"
            className="search-input"
            placeholder="Filter by ID, service, title, or commander…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <label htmlFor="severity-filter" className="visually-hidden">
            Filter by severity
          </label>
          <select
            id="severity-filter"
            className="select-input"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | Severity)}
          >
            <option value="ALL">All severities</option>
            <option value="SEV-1">SEV-1</option>
            <option value="SEV-2">SEV-2</option>
            <option value="SEV-3">SEV-3</option>
            <option value="SEV-4">SEV-4</option>
          </select>

          <label htmlFor="status-filter" className="visually-hidden">
            Filter by incident status
          </label>
          <select
            id="status-filter"
            className="select-input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | IncidentStatus)}
          >
            <option value="ALL">All statuses</option>
            <option value="Investigating">Investigating</option>
            <option value="Mitigated">Mitigated</option>
            <option value="Postmortem">Postmortem</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="incident-table-caption"
          className="table-wrapper"
        >
          <table className="data-table">
            <caption id="incident-table-caption">
              Showing {filtered.length} of {incidents.length} incidents sorted by detection recency
            </caption>
            <thead>
              <tr>
                <th scope="col">Incident</th>
                <th scope="col">Service</th>
                <th scope="col">Severity</th>
                <th scope="col">Status</th>
                <th scope="col">MTTD / MTTR</th>
                <th scope="col">SLA Drift</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 28 }}>
                    No incidents match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((incident) => {
                  const metrics = computeIncidentMetrics(incident)
                  const barPct = Math.min(100, metrics.slaBudgetPercent)
                  return (
                    <tr
                      key={incident.id}
                      className={incident.id === selectedIncidentId ? 'selected-row' : ''}
                    >
                      <th scope="row">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent)' }}>
                            {incident.incidentKey}
                          </span>
                          <span>{incident.title}</span>
                          <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                            IC: {incident.commander}
                          </span>
                        </div>
                      </th>
                      <td data-label="Service">
                        <span className="mono" style={{ fontSize: '0.8rem' }}>
                          {incident.service}
                        </span>
                      </td>
                      <td data-label="Severity">
                        <span className={severityBadgeClass(incident.severity)}>
                          {incident.severity}
                        </span>
                      </td>
                      <td data-label="Status">
                        <span className={statusBadgeClass(incident.status)}>{incident.status}</span>
                      </td>
                      <td data-label="MTTD / MTTR" className="tabular">
                        <div style={{ fontWeight: 650 }}>
                          {formatDurationMinutes(metrics.mttrMinutes)}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          Ack: {formatDurationMinutes(metrics.mttdMinutes)}
                        </div>
                      </td>
                      <td data-label="SLA Drift" style={{ minWidth: 155 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <div className="sla-meter" aria-hidden="true">
                            <div
                              className={`sla-meter-fill ${metrics.slaStatus}`}
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                          <span
                            className="tabular"
                            style={{
                              fontSize: '0.76rem',
                              fontWeight: 650,
                              color:
                                metrics.slaStatus === 'breached'
                                  ? 'var(--danger)'
                                  : metrics.slaStatus === 'at-risk'
                                    ? 'var(--warning)'
                                    : 'var(--success)',
                            }}
                          >
                            {metrics.slaBudgetPercent}% • {formatDrift(metrics.slaDriftMinutes)}
                          </span>
                        </div>
                      </td>
                      <td data-label="Actions">
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => onSelectIncident(incident.id, 'workspace')}
                            aria-label={`Open timeline workspace for ${incident.incidentKey}`}
                          >
                            Timeline
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onSelectIncident(incident.id, 'postmortem')}
                            aria-label={`Open postmortem studio for ${incident.incidentKey}`}
                          >
                            <FileText size={14} aria-hidden="true" />
                            Brief
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
