import { useId, useMemo, useState } from 'react'
import { Check, Copy, Download, Sparkles } from 'lucide-react'
import {
  applyBlamelessSuggestions,
  compileBlamelessPostmortemJson,
  compileBlamelessPostmortemMarkdown,
  lintBlamelessLanguage,
} from '../lib/postmortem'
import type { ActionItem, Incident, RunbookCheck, TimelineEvent } from '../types'

interface PostmortemStudioViewProps {
  incidents: Incident[]
  selectedIncident: Incident | null
  timelineEvents: TimelineEvent[]
  actionItems: ActionItem[]
  runbookChecks: RunbookCheck[]
  onSelectIncident: (id: number) => void
  onApplyBlamelessRewrite: (incidentId: number, rewrittenRootCause: string) => Promise<void>
  onNotify: (message: string) => void
}

export function PostmortemStudioView({
  incidents,
  selectedIncident,
  timelineEvents,
  actionItems,
  runbookChecks,
  onSelectIncident,
  onApplyBlamelessRewrite,
  onNotify,
}: PostmortemStudioViewProps) {
  const idPrefix = useId()
  const [format, setFormat] = useState<'markdown' | 'json'>('markdown')
  const [copied, setCopied] = useState(false)

  const incident = selectedIncident ?? incidents[0] ?? null

  const scopedEvents = useMemo(
    () => (incident ? timelineEvents.filter((e) => e.incidentId === incident.id) : []),
    [incident, timelineEvents]
  )
  const scopedActions = useMemo(
    () => (incident ? actionItems.filter((a) => a.incidentId === incident.id) : []),
    [incident, actionItems]
  )
  const scopedChecks = useMemo(
    () => (incident ? runbookChecks.filter((c) => c.incidentId === incident.id) : []),
    [incident, runbookChecks]
  )

  const compiled = useMemo(() => {
    if (!incident) return ''
    return format === 'markdown'
      ? compileBlamelessPostmortemMarkdown(incident, scopedEvents, scopedActions, scopedChecks)
      : compileBlamelessPostmortemJson(incident, scopedEvents, scopedActions, scopedChecks)
  }, [incident, scopedEvents, scopedActions, scopedChecks, format])

  if (!incident) {
    return (
      <section className="panel">
        <h1 id="main-heading" tabIndex={-1}>
          Blameless Postmortem Studio
        </h1>
        <p>Declare an incident first to compile a postmortem brief.</p>
      </section>
    )
  }

  const lintFindings = lintBlamelessLanguage(
    `${incident.rootCause} ${incident.customerImpact} ${incident.contributingFactors.join(' ')}`
  )

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(compiled)
      setCopied(true)
      onNotify(`Copied ${incident.incidentKey} ${format.toUpperCase()} postmortem to clipboard.`)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      onNotify('Clipboard write unavailable in this context; use Download instead.')
    }
  }

  const handleDownload = () => {
    const ext = format === 'markdown' ? 'md' : 'json'
    const mime = format === 'markdown' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8'
    const blob = new Blob([compiled], { type: mime })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${incident.incidentKey.toLowerCase()}-postmortem.${ext}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    onNotify(`Downloaded ${incident.incidentKey.toLowerCase()}-postmortem.${ext}.`)
  }

  const handleAutoReframe = async () => {
    const rewritten = applyBlamelessSuggestions(incident.rootCause)
    await onApplyBlamelessRewrite(incident.id, rewritten)
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 id="main-heading" tabIndex={-1}>
            Blameless Postmortem Studio
          </h1>
          <p>
            Deterministically compile structured timelines, SLA telemetry, and owned follow-ups into wiki-ready Markdown or API JSON.
          </p>
        </div>

        <div className="header-actions">
          <label htmlFor={`${idPrefix}-pm-select`} className="visually-hidden">
            Select incident for postmortem export
          </label>
          <select
            id={`${idPrefix}-pm-select`}
            className="select-input"
            value={incident.id}
            onChange={(e) => onSelectIncident(Number(e.target.value))}
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.incidentKey} — {inc.title.slice(0, 48)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Blameless Language Linter */}
      <section
        className={`lint-banner ${lintFindings.length === 0 ? 'clean' : ''}`}
        aria-labelledby="blameless-lint-title"
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <h2 id="blameless-lint-title" style={{ margin: 0, fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={16} aria-hidden="true" />
              Blameless Language Linter — {lintFindings.length === 0 ? 'Clean' : `${lintFindings.length} Suggestion(s)`}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.84rem' }}>
              {lintFindings.length === 0
                ? 'Narrative focuses on systemic safeguards, telemetry gaps, and actionable engineering controls.'
                : 'Detected phrasing that attributes fault to individuals rather than missing system guardrails.'}
            </p>
          </div>
          {lintFindings.length > 0 && (
            <button type="button" className="btn btn-sm btn-primary" onClick={handleAutoReframe}>
              Apply Systemic Reframing
            </button>
          )}
        </div>

        {lintFindings.length > 0 && (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem' }}>
            {lintFindings.map((finding) => (
              <li key={finding.phrase}>
                Replace <strong>&ldquo;{finding.phrase}&rdquo;</strong> with{' '}
                <strong>&ldquo;{finding.suggestion}&rdquo;</strong> — {finding.rationale}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-labelledby="compiled-brief-heading">
        <div className="panel-header">
          <div>
            <h2 id="compiled-brief-heading">
              Compiled Brief: {incident.incidentKey} ({format === 'markdown' ? 'Markdown' : 'JSON'})
            </h2>
            <p className="panel-subtitle">
              Zero manual copy-pasting from Slack threads — synced live with timeline events, SLA calculations, and runbook status.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${format === 'markdown' ? 'btn-primary' : ''}`}
              aria-pressed={format === 'markdown'}
              onClick={() => setFormat('markdown')}
            >
              Markdown (.md)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${format === 'json' ? 'btn-primary' : ''}`}
              aria-pressed={format === 'json'}
              onClick={() => setFormat('json')}
            >
              Structured JSON
            </button>
            <button type="button" className="btn btn-sm" onClick={handleCopy}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" className="btn btn-sm" onClick={handleDownload}>
              <Download size={14} aria-hidden="true" />
              Download
            </button>
          </div>
        </div>

        <pre className="code-preview" aria-label="Compiled postmortem document">
          <code>{compiled}</code>
        </pre>
      </section>
    </>
  )
}
