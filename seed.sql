-- PulseBrief Idempotent Local Development Seed (`aws amplifygen3 local backend seed`)
-- Prerequisite: create a local user first so `auth."user"` contains the owner row:
--   printf %s "$DEMO_PASSWORD" | aws amplifygen3 local backend user create --email lead@pulsebrief.dev
--   aws amplifygen3 local backend seed

with seed_user as (
  select id from auth."user" order by "createdAt" asc limit 1
),
ins_ws as (
  insert into public.workspaces (owner_id, name, slug)
  select id, 'Core Platform SRE', 'core-platform-sre'
  from seed_user
  on conflict (slug) do nothing
  returning id, owner_id
),
ws as (
  select id, owner_id from ins_ws
  union all
  select w.id, w.owner_id from public.workspaces w where w.slug = 'core-platform-sre'
  limit 1
)
insert into public.incidents (
  workspace_id, owner_id, incident_key, title, service, severity, status,
  commander, customer_impact, root_cause, contributing_factors,
  detected_at, acknowledged_at, mitigated_at, resolved_at, sla_target_minutes
)
select
  ws.id,
  ws.owner_id,
  'INC-412',
  'Payment Webhook Queue Saturation in us-east-1',
  'payments-webhooks',
  'SEV-1',
  'Postmortem',
  'Maya Chen',
  '14.2% of merchant settlement webhooks delayed up to 38 minutes; zero duplicate charges.',
  'Unbounded retry backoff jitter after downstream TLS certificate rotation exhausted worker concurrency.',
  '["Missing circuit breaker on webhook dispatcher", "Alert threshold evaluated p50 latency instead of p99 queue age", "Runbook lacked dead-letter drain rate limit"]'::jsonb,
  now() - interval '6 hours',
  now() - interval '5 hours 53 minutes',
  now() - interval '5 hours 12 minutes',
  now() - interval '4 hours 35 minutes',
  45
from ws
where not exists (
  select 1 from public.incidents where workspace_id = ws.id and incident_key = 'INC-412'
);
