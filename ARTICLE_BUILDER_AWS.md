# Building PulseBrief: Async Incident Postmortems and SLA Drift Tracking on AWS Amplify Gen 3

Tag: `#workplace-efficiency`

## The Workplace Problem

After a production outage is mitigated, engineering teams hit a second, quieter outage of their own productivity. Responders spend 3 to 5 hours combing through Slack channels, PagerDuty pages, and CloudWatch alarms to assemble a timeline. Someone recalculates MTTD and MTTR in a spreadsheet. A week later, the postmortem sits half-finished in a wiki, and the P0 preventive engineering tasks quietly drift past their due dates until the same failure mode wakes someone up at 3 AM a month later.

I built PulseBrief to close that loop asynchronously. Instead of treating incident response, postmortem writing, and follow-up accountability as three disconnected tools, PulseBrief puts them in one fast TypeScript workspace powered by the new AWS Amplify (Gen 3) and developed with the AWS Agent Toolkit (`aws-amplify` skill).

## What PulseBrief Does

PulseBrief organizes incident workflows around five focused views:

- Incident Command Board tracks active and recent incidents with severity-tiered mitigation SLA targets (45m for SEV-1, 120m for SEV-2, 360m for SEV-3, 1440m for SEV-4), live SLA drift meters, and composite operational risk scores.
- Incident Timeline and Runbook Workspace lets responders log UTC events (`Detection`, `Triage`, `Mitigation`, `Communication`, `RootCause`, `Resolution`) with trace IDs or pull request references, while checking off containment and verification gates. Logging a `Mitigation` or `Resolution` event automatically timestamps the incident clock.
- Blameless Postmortem Studio compiles the incident's structured timeline, response telemetry, contributing factors, runbook checklist, and owned action items into publication-ready Markdown or structured `pulsebrief.postmortem.v1` JSON. Before export, a deterministic Blameless Language Linter scans narratives for individual-fault phrasing (such as `human error` or `forgot to`) and offers one-click systemic reframing.
- Action-Item SLA Escalation Tracker highlights overdue P0 and P1 follow-ups across every incident and enforces role-gated escalation (`Responder` -> `Lead` -> `Exec`).
- Executive Reliability Dashboard pairs an accessible SVG mitigation-versus-target chart with a service scorecard and a live PostgreSQL 17 Row-Level Security audit table.

To make evaluation frictionless, the frontend runs in dual mode. When `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` are injected by `aws amplifygen3 deploy` or `aws amplifygen3 local run`, PulseBrief connects directly to Managed PostgreSQL 17 and Better Auth through `@aws-amplifygen3/backend-client-js`. When opened without a live backend, it boots into a stateful browser sandbox so anyone can test every flow right away.

## Architecture on the New AWS Amplify

The entire hosting setup, SPA fallback, and Better Auth policy live in one version-controlled `amplify.jsonc` file:

```jsonc
{
  "name": "pulsebrief",
  "deploy": {
    "install": "npm ci",
    "build": "npm run build",
    "output_directory": "dist"
  },
  "spa_fallback": "/index.html",
  "backend": {
    "auth": {
      "appName": "PulseBrief",
      "emailAndPassword": {
        "enabled": true,
        "minPasswordLength": 10,
        "maxPasswordLength": 128
      }
    }
  },
  "env": {
    "preview": {},
    "production": {}
  }
}
```

Database tables, indexes, Row-Level Security policies, a `security_invoker = true` SLA summary view, and a `compute_workspace_reliability(bigint)` SQL RPC live in `migrations/20261226000100_create_pulsebrief_schema.sql`. On deployment, Amplify applies pending SQL migrations, runs `db lint` to check RLS coverage, and injects the backend URL and publishable key into Vite's `define` config.

## The "Aha" Moment During Development

The defining technical realization happened while designing multi-user workspace isolation in PostgreSQL 17. My first instinct for a shared SRE team table (`workspace_members`) was to write a `SELECT` policy that queried `workspace_members` directly to verify whether the signed-in user belonged to the same team. In PostgreSQL, self-referencing RLS policies immediately fail at runtime with `42P17: infinite recursion detected in policy`.

Reading through the AWS Agent Toolkit's `aws-amplify` skill references unlocked the clean pattern: place tiny `SECURITY DEFINER` membership lookup functions (`private.my_workspace_ids()` and `private.my_lead_workspace_ids()`) inside a dedicated `private` schema with `set search_path = ''`. Because Amplify's PostgREST Data API only serves the `public` schema, those helper functions cannot be invoked directly over `/rest/rpc`, yet every RLS policy on `incidents`, `timeline_events`, `action_items`, and `runbook_checks` can evaluate workspace membership cleanly in a single statement:

```sql
create schema if not exists private;

create or replace function private.my_workspace_ids()
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  select workspace_id
  from public.workspace_members
  where user_id = (select auth.uid())
$$;

create policy "incidents_select_member" on public.incidents
  for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
```

Combining that schema pattern with an `AFTER INSERT` trigger on `public.workspaces` that enrolls the creator as `Lead` eliminated every chicken-and-egg onboarding edge case without weakening RLS or adding custom backend middleware.

## Useful Tip and Community Resource

Installing the official `aws-amplify` skill from the open-source `aws/agent-toolkit-for-aws` repository (`aws agent-toolkit add-skill --skill-name aws-amplify`) saved hours of trial and error. Three specific guidelines from its `backend-auth-grants-rls.md` and `backend-page-with-login.md` reference docs are worth sharing with any builder shipping on Amplify Gen 3:

- Wrap `auth.uid()` as `(select auth.uid())` inside every RLS policy so PostgreSQL evaluates it once per statement rather than once per scanned row, and always index both foreign keys and policy filter columns.
- Leave `server.port` unset in `vite.config.ts`. `aws amplifygen3 local run` passes the next free port with `--strictPort`, so hardcoding a port causes unnecessary startup failures.
- Keep `"emailAndPassword": { "enabled": true }` explicitly inside `amplify.jsonc` whenever you add a custom `backend.auth` block, because a custom `auth` block replaces the defaults wholesale.

## What I Learned and What I Would Do Differently

Shipping full-stack SQL migrations alongside a Vite SPA showed me how much velocity comes from keeping authorization in the database instead of duplicating checks across API routes. To lock those invariants in permanently, I added automated Vitest regression tests (`src/test/rbac-and-schema.test.ts`) that parse `amplify.jsonc` and statically audit the SQL migration to ensure every tenant table has RLS enabled, `authenticated`-only grants, `(select auth.uid())`, and `security_invoker = true` views. All 30 unit, schema-security, and React Testing Library integration tests pass alongside zero headless Chrome console errors.

If I started a second iteration tomorrow, I would add two capabilities on top of the same schema: inbound webhook normalization from PagerDuty and CloudWatch Alarms to auto-create `Detection` timeline entries, and a Postgres GIN full-text search index over past postmortems so on-call responders see similar historical root causes the moment they declare an incident.

## Projected Costs to Run PulseBrief

PulseBrief is designed to run on the AWS Amplify Basic plan at $0/month with no time limit. The Basic plan bundles global CDN hosting, Managed Serverless PostgreSQL 17, Better Auth, and the PostgREST Data API, with overages turned off by default so small engineering teams cannot trigger surprise cloud bills. Because Basic plan backends pause after 7 days of zero traffic, a team using PulseBrief daily for incident drills, postmortems, and weekly reliability reviews stays comfortably inside the $0/month tier. When an organization scales to dozens of engineers or requires dedicated production capacity and shorter sleep/wake tolerances, upgrading to the Amplify Pro plan is a predictable $20/month flat team fee.

## Links

- Source repository: `https://github.com/baijl9924/pulsebrief-amplify-ideas`
- Live AWS Amplify URL: `<INSERT_YOUR_AMPLIFY_APP_URL_AFTER_DEPLOY>`
- Demo walkthrough video: `<INSERT_DEMO_VIDEO_LINK>`
