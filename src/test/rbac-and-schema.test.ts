import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { mapAuthError } from '../lib/amplifyAdapter'
import { nextIncidentKey } from '../lib/localDemoAdapter'
import { canPerformAction, RLS_POLICY_MATRIX } from '../lib/rbac'

const ROOT_DIR = path.resolve(process.cwd())

function stripJsoncComments(raw: string): string {
  return raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

describe('RBAC permissions & Amplify Gen 3 security invariants', () => {
  it('enforces Responder vs Lead vs Exec authorization boundaries', () => {
    expect(canPerformAction('Responder', 'createIncident')).toBe(true)
    expect(canPerformAction('Responder', 'appendTimeline')).toBe(true)
    expect(canPerformAction('Responder', 'changeIncidentStatus')).toBe(false)
    expect(canPerformAction('Responder', 'escalateAction')).toBe(false)
    expect(canPerformAction('Responder', 'deleteIncident', { isRecordOwner: false })).toBe(false)
    expect(canPerformAction('Responder', 'deleteIncident', { isRecordOwner: true })).toBe(true)

    expect(canPerformAction('Lead', 'changeIncidentStatus')).toBe(true)
    expect(canPerformAction('Lead', 'escalateAction')).toBe(true)
    expect(canPerformAction('Lead', 'deleteIncident', { isRecordOwner: false })).toBe(true)

    expect(canPerformAction('Exec', 'escalateAction')).toBe(true)
    expect(canPerformAction('Exec', 'viewExecDashboard')).toBe(true)
  })

  it('maps Better Auth / Amplify Gen 3 error codes to friendly messages', () => {
    expect(mapAuthError({ status: 0 })).toContain('Cannot reach the Amplify backend')
    expect(mapAuthError({ code: 'INVALID_EMAIL_OR_PASSWORD' })).toContain('does not match')
    expect(mapAuthError({ code: 'PASSWORD_TOO_SHORT' })).toContain('at least 10 characters')
    expect(mapAuthError({ code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' })).toContain('already exists')
  })

  it('computes monotonically increasing incident keys', () => {
    expect(nextIncidentKey(['INC-412', 'INC-421', 'INC-418'])).toBe('INC-422')
    expect(nextIncidentKey([])).toBe('INC-421')
  })

  it('validates amplify.jsonc strictly conforms to AWS Amplify Gen 3 rules', () => {
    const raw = fs.readFileSync(path.join(ROOT_DIR, 'amplify.jsonc'), 'utf8')
    const parsed = JSON.parse(stripJsoncComments(raw)) as {
      name: string
      spa_fallback: string
      deploy: { install: string; build: string; output_directory: string }
      backend: {
        auth: {
          appName: string
          emailAndPassword: { enabled: boolean; minPasswordLength: number }
          trustedOrigins?: string[]
        }
      }
    }

    expect(parsed.name).toMatch(/^[a-z0-9][a-z0-9._-]{0,39}$/)
    expect(parsed.deploy.output_directory).toBe('dist')
    expect(parsed.spa_fallback).toBe('/index.html')
    expect(parsed.backend.auth.appName).toBe('PulseBrief')
    expect(parsed.backend.auth.emailAndPassword.enabled).toBe(true)
    expect(parsed.backend.auth.emailAndPassword.minPasswordLength).toBeGreaterThanOrEqual(8)
    expect(parsed.backend.auth.trustedOrigins ?? []).not.toContain('*')
  })

  it('audits PostgreSQL 17 migration for RLS, identity keys, grants, and security_invoker', () => {
    const sql = fs.readFileSync(
      path.join(ROOT_DIR, 'migrations/20261226000100_create_pulsebrief_schema.sql'),
      'utf8'
    )

    // Every modeled public table must enable RLS and grant privileges to authenticated only
    for (const spec of RLS_POLICY_MATRIX) {
      expect(sql).toContain(`alter table ${spec.table} enable row level security;`)
      expect(sql).toContain(`on ${spec.table} to authenticated;`)
    }

    // Never grant tenant incident tables to anon
    expect(sql).not.toMatch(/grant\s+.*\son\s+public\.(incidents|action_items|timeline_events)\s+to\s+anon/i)

    // Policies must wrap auth.uid() as (select auth.uid()) for per-statement evaluation
    expect(sql).toContain('(select auth.uid())')

    // Helper functions live in private schema with pinned search_path
    expect(sql).toContain('create schema if not exists private;')
    expect(sql).toContain('create or replace function private.my_workspace_ids()')
    expect(sql).toContain("set search_path = ''")

    // Views must enforce caller RLS via security_invoker = true
    expect(sql).toContain('with (security_invoker = true)')
  })
})
