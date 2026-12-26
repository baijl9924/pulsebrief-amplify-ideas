import type {
  ActionItem,
  BlameLintFinding,
  Incident,
  RunbookCheck,
  TimelineEvent,
} from '../types'
import {
  computeActionSlaState,
  computeIncidentMetrics,
  formatDrift,
  formatDurationMinutes,
} from './analytics'

interface BlameRule {
  pattern: RegExp
  phrase: string
  suggestion: string
  rationale: string
}

const BLAME_RULES: BlameRule[] = [
  {
    pattern: /\bhuman error\b/gi,
    phrase: 'human error',
    suggestion: 'missing automated guardrail',
    rationale: 'Focus on the system safeguard gap rather than labeling an operator.',
  },
  {
    pattern: /\bforgot to\b/gi,
    phrase: 'forgot to',
    suggestion: 'had no automated preflight check to',
    rationale: 'Reframes manual memory reliance into a workflow automation opportunity.',
  },
  {
    pattern: /\bfailed to\b/gi,
    phrase: 'failed to',
    suggestion: 'lacked an automated gate to',
    rationale: 'Highlights missing verification tooling instead of individual fault.',
  },
  {
    pattern: /\b(user|engineer|operator|developer)'s fault\b/gi,
    phrase: "individual's fault",
    suggestion: 'a systemic process gap',
    rationale: 'Blameless postmortems examine operational conditions, not personal culpability.',
  },
  {
    pattern: /\bcareless(ly)?\b/gi,
    phrase: 'careless',
    suggestion: 'under high cognitive load without validation prompts',
    rationale: 'Replaces subjective judgment with actionable operational context.',
  },
  {
    pattern: /\bshould have known\b/gi,
    phrase: 'should have known',
    suggestion: 'did not have clear observability surfaced for',
    rationale: 'Avoids hindsight bias and targets telemetry or runbook clarity.',
  },
]

export function lintBlamelessLanguage(text: string): BlameLintFinding[] {
  const findings: BlameLintFinding[] = []
  for (const rule of BLAME_RULES) {
    rule.pattern.lastIndex = 0
    if (rule.pattern.test(text)) {
      findings.push({
        phrase: rule.phrase,
        suggestion: rule.suggestion,
        rationale: rule.rationale,
      })
    }
  }
  return findings
}

export function applyBlamelessSuggestions(text: string): string {
  let updated = text
  for (const rule of BLAME_RULES) {
    updated = updated.replace(rule.pattern, rule.suggestion)
  }
  return updated
}

export function compileBlamelessPostmortemMarkdown(
  incident: Incident,
  events: TimelineEvent[],
  actions: ActionItem[],
  checks: RunbookCheck[],
  nowMs = Date.now()
): string {
  const metrics = computeIncidentMetrics(incident, nowMs)
  const sortedEvents = [...events].sort(
    (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
  )
  const completedChecks = checks.filter((c) => c.completed).length
  const totalChecks = checks.length

  const factorsSection = incident.contributingFactors.length
    ? incident.contributingFactors.map((f) => `- ${f}`).join('\n')
    : '- _Pending systemic contributing-factor review._'

  const timelineRows = sortedEvents.length
    ? sortedEvents
        .map((evt) => {
          const utcTime = evt.occurredAt.replace('T', ' ').slice(0, 16) + ' UTC'
          const evidence = evt.evidenceRef ? ` (\`${evt.evidenceRef}\`)` : ''
          return `| ${utcTime} | **${evt.eventType}** | ${evt.author} | ${evt.summary}${evidence} |`
        })
        .join('\n')
    : '| _No events logged yet_ | — | — | Add timeline entries to build audit trail |'

  const actionRows = actions.length
    ? actions
        .map((item) => {
          const sla = computeActionSlaState(item, nowMs)
          const escBadge = item.escalated ? `ESCALATED (${sla.escalationTarget})` : sla.statusLabel
          return `| **${item.priority}** | ${item.title} | ${item.assignee} | ${item.status} | ${escBadge} |`
        })
        .join('\n')
    : '| — | _No follow-up actions tracked yet_ | — | — | — |'

  const checkRows = checks.length
    ? checks
        .map((c) => `- [${c.completed ? 'x' : ' '}] **${c.category}**: ${c.stepLabel}${c.verifiedBy ? ` _(verified by ${c.verifiedBy})_` : ''}`)
        .join('\n')
    : '- [ ] Confirm customer comms and monitoring alerts'

  const combinedText = [
    incident.customerImpact,
    incident.rootCause,
    ...incident.contributingFactors,
    ...sortedEvents.map((e) => e.summary),
  ].join(' ')
  const lintFindings = lintBlamelessLanguage(combinedText)
  const lintLine =
    lintFindings.length === 0
      ? 'Passed — 0 blameful phrases detected.'
      : `${lintFindings.length} phrasing suggestion(s) flagged for systemic reframing.`

  return [
    `# Blameless Postmortem: ${incident.incidentKey} — ${incident.title}`,
    '',
    `> **Service:** \`${incident.service}\` | **Severity:** \`${incident.severity}\` | **Status:** \`${incident.status}\` | **Incident Commander:** ${incident.commander}`,
    '',
    '## 1. Executive Summary & Customer Impact',
    incident.customerImpact || '_Impact statement pending confirmation._',
    '',
    '## 2. Response Telemetry & SLA Drift',
    '| Metric | Observed | Target / Evaluation |',
    '| :--- | :--- | :--- |',
    `| **MTTD (Detection → Ack)** | ${formatDurationMinutes(metrics.mttdMinutes)} | Alert routing latency |`,
    `| **MTTM (Detection → Mitigation)** | ${formatDurationMinutes(metrics.mttmMinutes)} | SLA Target: ${formatDurationMinutes(incident.slaTargetMinutes)} |`,
    `| **MTTR (Total Resolution Clock)** | ${formatDurationMinutes(metrics.mttrMinutes)} | Risk Score: ${metrics.riskScore}/100 |`,
    `| **SLA Budget Consumed** | ${metrics.slaBudgetPercent}% | ${formatDrift(metrics.slaDriftMinutes)} |`,
    `| **Runbook Verification** | ${completedChecks}/${totalChecks} steps | ${totalChecks > 0 ? Math.round((completedChecks / totalChecks) * 100) : 0}% complete |`,
    `| **Blameless Language Check** | ${lintFindings.length === 0 ? 'Clean' : 'Needs Review'} | ${lintLine} |`,
    '',
    '## 3. Root Cause & Systemic Contributing Factors',
    incident.rootCause || '_Root cause analysis in progress._',
    '',
    '### Contributing Factors',
    factorsSection,
    '',
    '## 4. Chronological Incident Timeline (UTC)',
    '| Timestamp (UTC) | Phase | Author | Summary & Evidence |',
    '| :--- | :--- | :--- | :--- |',
    timelineRows,
    '',
    '## 5. Owned Action Items & SLA Accountability',
    '| Priority | Action Item | Owner | Status | SLA / Escalation |',
    '| :--- | :--- | :--- | :--- | :--- |',
    actionRows,
    '',
    '## 6. Runbook Verification Checklist',
    checkRows,
    '',
    '---',
    '_Compiled asynchronously by **PulseBrief** on AWS Amplify Gen 3 (PostgreSQL 17 + RLS)._',
  ].join('\n')
}

export function compileBlamelessPostmortemJson(
  incident: Incident,
  events: TimelineEvent[],
  actions: ActionItem[],
  checks: RunbookCheck[],
  nowMs = Date.now()
): string {
  const metrics = computeIncidentMetrics(incident, nowMs)
  const sortedEvents = [...events].sort(
    (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)
  )
  const payload = {
    schemaVersion: 'pulsebrief.postmortem.v1',
    generatedAt: new Date(nowMs).toISOString(),
    incident: {
      incidentKey: incident.incidentKey,
      title: incident.title,
      service: incident.service,
      severity: incident.severity,
      status: incident.status,
      commander: incident.commander,
      customerImpact: incident.customerImpact,
      rootCause: incident.rootCause,
      contributingFactors: incident.contributingFactors,
      slaTargetMinutes: incident.slaTargetMinutes,
    },
    telemetry: metrics,
    timeline: sortedEvents.map((e) => ({
      occurredAt: e.occurredAt,
      eventType: e.eventType,
      author: e.author,
      summary: e.summary,
      evidenceRef: e.evidenceRef,
    })),
    actionItems: actions.map((a) => ({
      priority: a.priority,
      title: a.title,
      assignee: a.assignee,
      status: a.status,
      dueAt: a.dueAt,
      escalated: a.escalated,
      sla: computeActionSlaState(a, nowMs),
    })),
    runbookChecks: checks.map((c) => ({
      category: c.category,
      stepLabel: c.stepLabel,
      completed: c.completed,
      verifiedBy: c.verifiedBy,
    })),
  }
  return JSON.stringify(payload, null, 2)
}
