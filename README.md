# PulseBrief

Asynchronous Incident Postmortem, SLA Drift, and Action-Item Ownership Hub built on AWS Amplify Gen 3 (`amplify.jsonc`, Managed Serverless PostgreSQL 17, Better Auth, PostgREST Data API, and Row-Level Security) using the AWS Agent Toolkit `aws-amplify` skill.

Built for the AWS Amplify Your Ideas competition under `#workplace-efficiency`.

![PulseBrief Incident Command Board](docs/screenshots/01-command-board.png)

## Why PulseBrief Exists

Engineering and SRE teams regularly lose 3 to 5 hours per production incident reconstructing Slack threads into postmortems, recalculating MTTD and MTTR by hand, and chasing follow-up engineering fixes that silently slip past their due dates.

PulseBrief turns incident records, UTC timeline observations, runbook verification checks, and owned action items into one asynchronous workspace:

- Real-time Incident Command Board with severity-tiered mitigation SLA targets (`SEV-1` 45m, `SEV-2` 120m, `SEV-3` 360m, `SEV-4` 1440m), live SLA drift meters, and risk scoring
- Chronological Evidence Timeline & Runbook Workspace where logging `Mitigation` or `Resolution` events automatically stamps response clocks
- Blameless Postmortem Studio with an automated Blameless Language Linter (flags phrases like `human error` or `forgot to` and offers one-click systemic reframing) plus one-click Markdown and `pulsebrief.postmortem.v1` JSON export
- Action-Item SLA Escalation Tracker with countdown badges and role-gated escalation (`Responder` -> `Lead` -> `Exec`)
- Executive Reliability Dashboard with an accessible SVG mitigation-vs-target chart, Service Reliability Scorecard, and live PostgreSQL 17 Row-Level Security audit matrix

![PulseBrief Blameless Postmortem Studio](docs/screenshots/04-postmortem-lint.png)

## AWS Amplify Gen 3 Architecture

```text
React 19 + TypeScript + Vite 6 SPA (src/)
   |
   |  @aws-amplifygen3/backend-client-js (createClient)
   |  (auto-falls back to Local Interactive Sandbox when AMPLIFY_BACKEND_URL is unset)
   v
AWS Amplify Gen 3 Unified Hosting + Backend (amplify.jsonc)
   |-- Global Edge CDN + SPA Fallback (/index.html)
   |-- Better Auth (/auth, email + password min 10 chars, JWT sessions)
   |-- PostgREST Data API (/rest/*, authenticated JWT bearer)
   +-- Managed Serverless PostgreSQL 17 (migrations/20261226000100_create_pulsebrief_schema.sql)
          |-- 6 tenant tables with identity keys + RLS enabled
          |-- private.my_workspace_ids() & private.my_lead_workspace_ids() helpers
          |-- public.incident_sla_summary view (security_invoker = true)
          +-- public.compute_workspace_reliability(p_workspace_id) RPC
```

Every database rule in `migrations/20261226000100_create_pulsebrief_schema.sql` follows the official AWS Agent Toolkit `aws-amplify` skill guardrails:

- All primary keys use `bigint generated always as identity` to avoid primary-key probing under RLS.
- Tenant ownership columns use `owner_id text not null default auth.uid()` matching Better Auth's `auth."user"(id)` text identifier.
- Membership lookup helpers live in the unexposed `private` schema (`security definer`, `set search_path = ''`) to prevent PostgreSQL `42P17` infinite policy recursion.
- Every RLS policy wraps `(select auth.uid())` for per-statement evaluation, pairs every `UPDATE` with both `USING` and `WITH CHECK` plus a `SELECT` policy, and indexes every foreign key and policy filter column.
- Least-privilege grants expose tables to `authenticated` only, with zero `anon` read or write access to tenant incident records.

![PulseBrief Executive Reliability & RLS Matrix](docs/screenshots/08-exec-rls-dashboard.png)

## Quick Start (Local Development)

Prerequisites: Node.js `>= 22.12`, npm, and optionally AWS CLI v2 with Docker or Finch for the local Amplify Gen 3 stack.

```bash
npm ci
npm run dev
```

Without a backend running, PulseBrief starts immediately in Interactive Sandbox mode pre-loaded with 4 realistic incidents, timelines, overdue action items, and a live `Responder` / `Lead` / `Exec` role switcher.

## Deploy Full-Stack to AWS Amplify Gen 3 ($0/mo Basic Plan)

Install the official AWS Amplify skill in the AWS Agent Toolkit:

```bash
aws agent-toolkit add-skill --skill-name aws-amplify
```

Verify AWS credentials, create the Amplify Gen 3 app, and deploy both the frontend and the Managed PostgreSQL 17 + Better Auth backend in one command:

```bash
aws amplifygen3 app list
aws amplifygen3 create --name pulsebrief
aws amplifygen3 deploy
```

During deployment, Amplify automatically applies `migrations/20261226000100_create_pulsebrief_schema.sql`, runs `db lint` to verify Row-Level Security, configures Better Auth from `amplify.jsonc`, and injects `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` into the Vite build via `vite.config.ts`.

To run the full stack locally with Docker/Finch before deploying:

```bash
aws amplifygen3 local run
```

To verify 2-user cross-tenant RLS isolation against the local stack or a preview environment (never run against production):

```bash
AMPLIFY_BACKEND_URL=http://localhost:3001 \
AMPLIFY_BACKEND_PUBLISHABLE_KEY=hpk_v1.local \
CHECK_LOGIN_PASSWORD="$(openssl rand -base64 18)" \
npm run check:rls
```

## Verification & Quality Gates

```bash
npm run build   # Strict TypeScript typecheck (tsc --noEmit) + Vite production bundle
npm test        # 30 Vitest unit, schema-security, and React Testing Library integration tests
```

The test suite verifies:

- MTTD, MTTM, MTTR, SLA drift boundaries, risk scores, and action-item escalation targets (`src/test/analytics.test.ts`)
- Blameless language linting, systemic rewrite invariants, chronological Markdown output, and `pulsebrief.postmortem.v1` JSON schema (`src/test/postmortem.test.ts`)
- RBAC authorization rules, Better Auth error mapping, `amplify.jsonc` schema compliance, and static SQL RLS/grant auditing (`src/test/rbac-and-schema.test.ts`)
- End-to-end UI workflows including native `<dialog>` incident creation, timeline logging, one-click blameless reframing, RBAC escalation gating, and adaptive `color-scheme` dark mode (`src/test/app.integration.test.tsx`, `src/test/theme-and-sandbox.test.ts`)

![PulseBrief Dark Mode](docs/screenshots/10-dark-mode-board.png)

## License

MIT
