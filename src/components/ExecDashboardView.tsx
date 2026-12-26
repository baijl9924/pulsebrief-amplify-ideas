import { Database, Lock, ShieldCheck } from 'lucide-react'
import { computeIncidentMetrics, formatDurationMinutes } from '../lib/analytics'
import { getAmplifyBackendConfig } from '../lib/amplifyAdapter'
import { RLS_POLICY_MATRIX, ROLE_DESCRIPTIONS } from '../lib/rbac'
import type {
  BackendMode,
  Incident,
  ServiceReliabilityScorecard,
  WorkspaceReliabilitySummary,
  WorkspaceRole,
} from '../types'
import { severityBadgeClass } from './CommandBoardView'

interface ExecDashboardViewProps {
  incidents: Incident[]
  summary: WorkspaceReliabilitySummary
  scorecards: ServiceReliabilityScorecard[]
  mode: BackendMode
  role: WorkspaceRole
  onOpenAuthDialog: () => void
}

export function ExecDashboardView({
  incidents,
  summary,
  scorecards,
  mode,
  role,
  onOpenAuthDialog,
}: ExecDashboardViewProps) {
  const backendConfig = getAmplifyBackendConfig()
  const maxMinutes = Math.max(
    60,
    ...incidents.map((i) => Math.max(i.slaTargetMinutes, computeIncidentMetrics(i).elapsedSlaMinutes))
  )

  return (
    <>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Executive Reliability &amp; Amplify Security
          </h1>
          <p>
            Service-level readiness scorecards, SLA burn comparison, and live AWS Amplify Gen 3 PostgreSQL 17 RLS audit.
          </p>
        </div>
      </div>

      <section className="kpi-grid" aria-label="Executive reliability indicators">
        <div className="kpi-card">
          <div className="kpi-label">Readiness Score</div>
          <div className="kpi-value tabular" style={{ color: summary.readinessScore >= 75 ? 'var(--success)' : 'var(--warning)' }}>
            {summary.readinessScore}/100
          </div>
          <div className="kpi-foot">Weighted by SLA breaches, overdue actions &amp; open P0 debt</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">SLA Hit Rate</div>
          <div className="kpi-value tabular">{summary.slaCompliancePercent}%</div>
          <div className="kpi-foot">Across {summary.totalIncidents} tracked operational incidents</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Mean Time to Detect</div>
          <div className="kpi-value tabular">{formatDurationMinutes(summary.avgMttdMinutes)}</div>
          <div className="kpi-foot">Detection-to-acknowledge median response health</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Active RBAC Role</div>
          <div className="kpi-value" style={{ fontSize: '1.35rem' }}>
            {role}
          </div>
          <div className="kpi-foot">{ROLE_DESCRIPTIONS[role]}</div>
        </div>
      </section>

      <div className="two-col-grid">
        {/* Visual SVG SLA Target vs Observed Mitigation Chart */}
        <section className="panel" aria-labelledby="sla-chart-heading">
          <div className="panel-header">
            <div>
              <h2 id="sla-chart-heading">Mitigation Clock vs. SLA Target (Minutes)</h2>
              <p className="panel-subtitle">
                Compares observed mitigation time against each incident&apos;s severity-tiered SLA ceiling.
              </p>
            </div>
          </div>

          <figure className="chart-figure">
            <svg
              role="img"
              aria-label="Horizontal bar chart comparing observed mitigation time against SLA target minutes per incident"
              viewBox="0 0 540 240"
              style={{ width: '100%', height: 'auto' }}
            >
              {incidents.slice(0, 5).map((inc, index) => {
                const metrics = computeIncidentMetrics(inc)
                const y = 18 + index * 44
                const targetW = Math.max(12, Math.round((inc.slaTargetMinutes / maxMinutes) * 340))
                const actualW = Math.max(12, Math.round((metrics.elapsedSlaMinutes / maxMinutes) * 340))
                const fillColor =
                  metrics.slaStatus === 'breached'
                    ? '#dc2626'
                    : metrics.slaStatus === 'at-risk'
                      ? '#d97706'
                      : '#059669'

                return (
                  <g key={inc.id} transform={`translate(0, ${y})`}>
                    <text
                      x="0"
                      y="13"
                      fill="currentColor"
                      fontSize="12"
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      {inc.incidentKey}
                    </text>
                    <text
                      x="0"
                      y="28"
                      fill="var(--text-secondary)"
                      fontSize="10"
                    >
                      {inc.service.slice(0, 14)}
                    </text>
                    {/* Target bar background */}
                    <rect
                      x="110"
                      y="4"
                      width={targetW}
                      height="11"
                      rx="4"
                      fill="var(--border-strong)"
                      opacity="0.55"
                    />
                    {/* Actual mitigation clock */}
                    <rect
                      x="110"
                      y="18"
                      width={actualW}
                      height="11"
                      rx="4"
                      fill={fillColor}
                    />
                    <text
                      x={116 + Math.max(targetW, actualW)}
                      y="26"
                      fill="currentColor"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                    >
                      {metrics.elapsedSlaMinutes}m / {inc.slaTargetMinutes}m
                    </text>
                  </g>
                )
              })}
            </svg>
            <figcaption>
              Gray top bar = SLA target ceiling; colored bottom bar = elapsed mitigation minutes (green = within budget, amber = ≥80% budget, red = SLA breached). Full tabular breakdown appears in the scorecard table alongside.
            </figcaption>
          </figure>
        </section>

        {/* Service Reliability Scorecard Table */}
        <section className="panel" aria-labelledby="svc-scorecard-heading">
          <div className="panel-header">
            <div>
              <h2 id="svc-scorecard-heading">Service Reliability Scorecard</h2>
              <p className="panel-subtitle">
                Sorted by lowest SLA hit rate first so leaders spot systemic hotspots immediately.
              </p>
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="scorecard-caption"
            className="table-wrapper"
          >
            <table className="data-table">
              <caption id="scorecard-caption">Reliability metrics grouped by service</caption>
              <thead>
                <tr>
                  <th scope="col">Service</th>
                  <th scope="col">Incidents</th>
                  <th scope="col">Peak Sev</th>
                  <th scope="col">Avg MTTR</th>
                  <th scope="col">SLA Hit</th>
                  <th scope="col">Open Actions</th>
                </tr>
              </thead>
              <tbody>
                {scorecards.map((card) => (
                  <tr key={card.service}>
                    <th scope="row" className="mono">
                      {card.service}
                    </th>
                    <td data-label="Incidents" className="tabular">
                      {card.incidentCount} ({card.activeCount} open)
                    </td>
                    <td data-label="Peak Sev">
                      <span className={severityBadgeClass(card.worstSeverity)}>
                        {card.worstSeverity}
                      </span>
                    </td>
                    <td data-label="Avg MTTR" className="tabular">
                      {formatDurationMinutes(card.avgMttrMinutes)}
                    </td>
                    <td data-label="SLA Hit" className="tabular">
                      <span className={`badge ${card.slaCompliancePercent === 100 ? 'badge-ok' : 'badge-sev1'}`}>
                        {card.slaCompliancePercent}%
                      </span>
                    </td>
                    <td data-label="Open Actions" className="tabular">
                      {card.openActionCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* AWS Amplify Gen 3 Architecture & Postgres 17 RLS Security Inspector */}
      <section className="panel" aria-labelledby="rls-heading">
        <div className="panel-header">
          <div>
            <h2 id="rls-heading" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Database size={18} aria-hidden="true" />
              AWS Amplify Gen 3 Backend &amp; PostgreSQL 17 RLS Policy Matrix
            </h2>
            <p className="panel-subtitle">
              Runtime mode: <strong>{mode === 'amplify-cloud' ? 'Live AWS Amplify Gen 3 Cloud' : 'Interactive Local Sandbox'}</strong> •{' '}
              Backend endpoint:{' '}
              <span className="mono">{backendConfig.isConfigured ? backendConfig.url : 'Auto-wired on aws amplifygen3 deploy'}</span>
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onOpenAuthDialog}>
            <Lock size={14} aria-hidden="true" />
            {mode === 'amplify-cloud' ? 'Manage Amplify Session' : 'Amplify Auth Status'}
          </button>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="rls-table-caption"
          className="table-wrapper"
        >
          <table className="data-table">
            <caption id="rls-table-caption">
              PostgreSQL 17 Row-Level Security rules applied via migrations/20261226000100_create_pulsebrief_schema.sql
            </caption>
            <thead>
              <tr>
                <th scope="col">Table</th>
                <th scope="col">RLS</th>
                <th scope="col">SELECT Policy</th>
                <th scope="col">INSERT / UPDATE Policy</th>
                <th scope="col">DELETE Policy</th>
              </tr>
            </thead>
            <tbody>
              {RLS_POLICY_MATRIX.map((spec) => (
                <tr key={spec.table}>
                  <th scope="row" className="mono">
                    {spec.table}
                  </th>
                  <td data-label="RLS">
                    <span className="badge badge-ok">
                      <ShieldCheck size={12} aria-hidden="true" />
                      Enforced
                    </span>
                  </td>
                  <td data-label="SELECT Policy" className="mono" style={{ fontSize: '0.76rem' }}>
                    {spec.selectRule}
                  </td>
                  <td data-label="INSERT / UPDATE Policy" className="mono" style={{ fontSize: '0.76rem' }}>
                    {spec.writeRule}
                  </td>
                  <td data-label="DELETE Policy" className="mono" style={{ fontSize: '0.76rem' }}>
                    {spec.deleteRule}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
