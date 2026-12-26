import { describe, expect, it } from 'vitest'
import {
  applyBlamelessSuggestions,
  compileBlamelessPostmortemJson,
  compileBlamelessPostmortemMarkdown,
  lintBlamelessLanguage,
} from '../lib/postmortem'
import { createInitialDemoSnapshot } from '../lib/seedData'

const FIXED_NOW = Date.parse('2026-12-26T12:00:00.000Z')

describe('postmortem — Blameless Linter & Deterministic Compiler', () => {
  it('detects blameful anti-patterns in incident narratives', () => {
    const sample =
      "The outage happened due to human error when an operator forgot to run the script and was careless; it was the engineer's fault."
    const findings = lintBlamelessLanguage(sample)
    const phrases = findings.map((f) => f.phrase)
    expect(phrases).toContain('human error')
    expect(phrases).toContain('forgot to')
    expect(phrases).toContain('careless')
    expect(phrases).toContain("individual's fault")
  })

  it('rewrites blameful text into systemic phrasing that passes the linter cleanly', () => {
    const raw = 'Caused by human error after a responder forgot to enable circuit breaking.'
    const reframed = applyBlamelessSuggestions(raw)
    expect(reframed).toContain('missing automated guardrail')
    expect(reframed).toContain('had no automated preflight check to')
    expect(lintBlamelessLanguage(reframed)).toHaveLength(0)
  })

  it('compiles a complete Markdown postmortem with chronologically sorted UTC timeline', () => {
    const demo = createInitialDemoSnapshot(FIXED_NOW)
    const inc = demo.incidents[0]
    const events = [...demo.timelineEvents.filter((e) => e.incidentId === inc.id)].reverse()
    const actions = demo.actionItems.filter((a) => a.incidentId === inc.id)
    const checks = demo.runbookChecks.filter((c) => c.incidentId === inc.id)

    const md = compileBlamelessPostmortemMarkdown(inc, events, actions, checks, FIXED_NOW)
    expect(md).toContain(`# Blameless Postmortem: ${inc.incidentKey}`)
    expect(md).toContain('## 2. Response Telemetry & SLA Drift')
    expect(md).toContain('## 4. Chronological Incident Timeline (UTC)')
    expect(md).toContain('ESCALATED (Exec)')
    expect(md).toContain('AWS Amplify Gen 3')

    // Ensure Detection event appears before Resolution even when input was reversed
    const detectionIdx = md.indexOf('**Detection**')
    const resolutionIdx = md.indexOf('**Resolution**')
    expect(detectionIdx).toBeGreaterThan(-1)
    expect(resolutionIdx).toBeGreaterThan(detectionIdx)
  })

  it('compiles valid structured JSON schema output for external ticket sync', () => {
    const demo = createInitialDemoSnapshot(FIXED_NOW)
    const inc = demo.incidents[0]
    const jsonRaw = compileBlamelessPostmortemJson(
      inc,
      demo.timelineEvents.filter((e) => e.incidentId === inc.id),
      demo.actionItems.filter((a) => a.incidentId === inc.id),
      demo.runbookChecks.filter((c) => c.incidentId === inc.id),
      FIXED_NOW
    )
    const parsed = JSON.parse(jsonRaw)
    expect(parsed.schemaVersion).toBe('pulsebrief.postmortem.v1')
    expect(parsed.incident.incidentKey).toBe('INC-418')
    expect(parsed.telemetry.slaStatus).toBe('breached')
    expect(parsed.timeline).toHaveLength(5)
    expect(parsed.actionItems).toHaveLength(3)
    expect(parsed.runbookChecks).toHaveLength(3)
  })
})
