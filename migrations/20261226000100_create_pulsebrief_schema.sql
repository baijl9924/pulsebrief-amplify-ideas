-- PulseBrief: AWS Amplify Gen 3 PostgreSQL 17 Schema, RLS Policies & Reliability RPC
-- Engineered following the AWS Agent Toolkit `aws-amplify` skill:
--   * `bigint generated always as identity` keys prevent RLS primary-key probing
--   * `owner_id text not null default auth.uid()` matches Better Auth's `auth."user"(id)` text type
--   * `private` schema holds SECURITY DEFINER helpers (unexposed by PostgREST `/rest/rpc`)
--   * Every RLS policy wraps `(select auth.uid())` so it evaluates once per statement
--   * Every UPDATE policy specifies both USING and WITH CHECK alongside a SELECT policy
--   * Every foreign key and policy filter column is indexed
--   * Views explicitly declare `with (security_invoker = true)`

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- 1. Workspaces & Team Membership (RBAC: Responder | Lead | Exec)
-- ---------------------------------------------------------------------------
create table public.workspaces (
  id         bigint generated always as identity primary key,
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  name       text not null check (char_length(trim(name)) between 2 and 80),
  slug       text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}$'),
  created_at timestamptz not null default now()
);

create index workspaces_owner_id_idx on public.workspaces (owner_id);

create table public.workspace_members (
  workspace_id bigint not null references public.workspaces(id) on delete cascade,
  user_id      text not null default auth.uid() references auth."user"(id) on delete cascade,
  role         text not null check (role in ('Responder', 'Lead', 'Exec')),
  joined_at    timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index workspace_members_user_id_idx on public.workspace_members (user_id);
create index workspace_members_workspace_role_idx on public.workspace_members (workspace_id, role);

-- Membership lookup helpers in `private` schema avoid 42P17 RLS recursion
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

create or replace function private.my_lead_workspace_ids()
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  select workspace_id
  from public.workspace_members
  where user_id = (select auth.uid())
    and role in ('Lead', 'Exec')
$$;

create or replace function private.enroll_workspace_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.owner_id is not null then
    insert into public.workspace_members (workspace_id, user_id, role)
    values (new.id, new.owner_id, 'Lead')
    on conflict (workspace_id, user_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger trg_enroll_workspace_creator
after insert on public.workspaces
for each row execute function private.enroll_workspace_creator();

grant usage on schema private to authenticated;
grant execute on function private.my_workspace_ids() to authenticated;
grant execute on function private.my_lead_workspace_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Incidents
-- ---------------------------------------------------------------------------
create table public.incidents (
  id                   bigint generated always as identity primary key,
  workspace_id         bigint not null references public.workspaces(id) on delete cascade,
  owner_id             text not null default auth.uid(),
  incident_key         text not null,
  title                text not null check (char_length(trim(title)) between 4 and 180),
  service              text not null check (char_length(trim(service)) between 2 and 80),
  severity             text not null check (severity in ('SEV-1', 'SEV-2', 'SEV-3', 'SEV-4')),
  status               text not null default 'Investigating'
                       check (status in ('Investigating', 'Mitigated', 'Postmortem', 'Resolved')),
  commander            text not null,
  customer_impact      text not null default '',
  root_cause           text not null default '',
  contributing_factors jsonb not null default '[]'::jsonb,
  detected_at          timestamptz not null default now(),
  acknowledged_at      timestamptz,
  mitigated_at         timestamptz,
  resolved_at          timestamptz,
  sla_target_minutes   integer not null default 60 check (sla_target_minutes between 5 and 10080),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (workspace_id, incident_key)
);

create index incidents_workspace_id_idx on public.incidents (workspace_id);
create index incidents_owner_id_idx on public.incidents (owner_id);
create index incidents_workspace_status_idx on public.incidents (workspace_id, status);
create index incidents_workspace_severity_idx on public.incidents (workspace_id, severity);

-- ---------------------------------------------------------------------------
-- 3. Timeline Events
-- ---------------------------------------------------------------------------
create table public.timeline_events (
  id           bigint generated always as identity primary key,
  incident_id  bigint not null references public.incidents(id) on delete cascade,
  workspace_id bigint not null references public.workspaces(id) on delete cascade,
  owner_id     text not null default auth.uid(),
  event_type   text not null check (
    event_type in ('Detection', 'Triage', 'Mitigation', 'Communication', 'RootCause', 'Resolution')
  ),
  occurred_at  timestamptz not null default now(),
  author       text not null,
  summary      text not null check (char_length(trim(summary)) >= 3),
  evidence_ref text not null default '',
  created_at   timestamptz not null default now()
);

create index timeline_events_incident_id_idx on public.timeline_events (incident_id, occurred_at);
create index timeline_events_workspace_id_idx on public.timeline_events (workspace_id);
create index timeline_events_owner_id_idx on public.timeline_events (owner_id);

-- ---------------------------------------------------------------------------
-- 4. Action Items & SLA Escalation Ownership
-- ---------------------------------------------------------------------------
create table public.action_items (
  id           bigint generated always as identity primary key,
  incident_id  bigint not null references public.incidents(id) on delete cascade,
  workspace_id bigint not null references public.workspaces(id) on delete cascade,
  owner_id     text not null default auth.uid(),
  title        text not null check (char_length(trim(title)) between 4 and 180),
  assignee     text not null,
  priority     text not null check (priority in ('P0', 'P1', 'P2')),
  status       text not null default 'Open' check (status in ('Open', 'InProgress', 'Blocked', 'Done')),
  due_at       timestamptz not null,
  escalated    boolean not null default false,
  runbook_ref  text not null default '',
  created_at   timestamptz not null default now()
);

create index action_items_incident_id_idx on public.action_items (incident_id);
create index action_items_workspace_id_idx on public.action_items (workspace_id);
create index action_items_owner_id_idx on public.action_items (owner_id);
create index action_items_due_status_idx on public.action_items (workspace_id, status, due_at);

-- ---------------------------------------------------------------------------
-- 5. Runbook Verification Checks
-- ---------------------------------------------------------------------------
create table public.runbook_checks (
  id           bigint generated always as identity primary key,
  incident_id  bigint not null references public.incidents(id) on delete cascade,
  workspace_id bigint not null references public.workspaces(id) on delete cascade,
  owner_id     text not null default auth.uid(),
  step_label   text not null check (char_length(trim(step_label)) >= 3),
  category     text not null check (category in ('Containment', 'Verification', 'Comms', 'Postmortem')),
  completed    boolean not null default false,
  verified_by  text not null default '',
  created_at   timestamptz not null default now()
);

create index runbook_checks_incident_id_idx on public.runbook_checks (incident_id);
create index runbook_checks_workspace_id_idx on public.runbook_checks (workspace_id);
create index runbook_checks_owner_id_idx on public.runbook_checks (owner_id);

-- ---------------------------------------------------------------------------
-- 6. Row-Level Security (RLS) & Explicit Grants
-- ---------------------------------------------------------------------------
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.incidents enable row level security;
alter table public.timeline_events enable row level security;
alter table public.action_items enable row level security;
alter table public.runbook_checks enable row level security;

-- workspaces policies
create policy "workspaces_select_member" on public.workspaces for select to authenticated
  using (owner_id = (select auth.uid()) or id in (select private.my_workspace_ids()));
create policy "workspaces_insert_own" on public.workspaces for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "workspaces_update_owner" on public.workspaces for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "workspaces_delete_owner" on public.workspaces for delete to authenticated
  using (owner_id = (select auth.uid()));

-- workspace_members policies
create policy "workspace_members_select_same_workspace" on public.workspace_members for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "workspace_members_insert_lead" on public.workspace_members for insert to authenticated
  with check (workspace_id in (select private.my_lead_workspace_ids()));
create policy "workspace_members_update_lead" on public.workspace_members for update to authenticated
  using (workspace_id in (select private.my_lead_workspace_ids()))
  with check (workspace_id in (select private.my_lead_workspace_ids()));
create policy "workspace_members_delete_lead" on public.workspace_members for delete to authenticated
  using (workspace_id in (select private.my_lead_workspace_ids()));

-- incidents policies
create policy "incidents_select_member" on public.incidents for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "incidents_insert_member" on public.incidents for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and workspace_id in (select private.my_workspace_ids())
  );
create policy "incidents_update_member" on public.incidents for update to authenticated
  using (workspace_id in (select private.my_workspace_ids()))
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "incidents_delete_owner_or_lead" on public.incidents for delete to authenticated
  using (
    owner_id = (select auth.uid())
    or workspace_id in (select private.my_lead_workspace_ids())
  );

-- timeline_events policies
create policy "timeline_events_select_member" on public.timeline_events for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "timeline_events_insert_member" on public.timeline_events for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and workspace_id in (select private.my_workspace_ids())
  );
create policy "timeline_events_update_owner_or_lead" on public.timeline_events for update to authenticated
  using (
    owner_id = (select auth.uid())
    or workspace_id in (select private.my_lead_workspace_ids())
  )
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "timeline_events_delete_owner_or_lead" on public.timeline_events for delete to authenticated
  using (
    owner_id = (select auth.uid())
    or workspace_id in (select private.my_lead_workspace_ids())
  );

-- action_items policies
create policy "action_items_select_member" on public.action_items for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "action_items_insert_member" on public.action_items for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and workspace_id in (select private.my_workspace_ids())
  );
create policy "action_items_update_member" on public.action_items for update to authenticated
  using (workspace_id in (select private.my_workspace_ids()))
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "action_items_delete_owner_or_lead" on public.action_items for delete to authenticated
  using (
    owner_id = (select auth.uid())
    or workspace_id in (select private.my_lead_workspace_ids())
  );

-- runbook_checks policies
create policy "runbook_checks_select_member" on public.runbook_checks for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "runbook_checks_insert_member" on public.runbook_checks for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and workspace_id in (select private.my_workspace_ids())
  );
create policy "runbook_checks_update_member" on public.runbook_checks for update to authenticated
  using (workspace_id in (select private.my_workspace_ids()))
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "runbook_checks_delete_owner_or_lead" on public.runbook_checks for delete to authenticated
  using (
    owner_id = (select auth.uid())
    or workspace_id in (select private.my_lead_workspace_ids())
  );

-- Explicit least-privilege table grants (no anon write/read grants on tenant incident data)
grant select, insert, update, delete on public.workspaces to authenticated;
grant select, insert, update, delete on public.workspace_members to authenticated;
grant select, insert, update, delete on public.incidents to authenticated;
grant select, insert, update, delete on public.timeline_events to authenticated;
grant select, insert, update, delete on public.action_items to authenticated;
grant select, insert, update, delete on public.runbook_checks to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Security-Invoker View & Reliability Analytics RPC
-- ---------------------------------------------------------------------------
create or replace view public.incident_sla_summary
with (security_invoker = true)
as
select
  i.id,
  i.workspace_id,
  i.incident_key,
  i.title,
  i.service,
  i.severity,
  i.status,
  i.sla_target_minutes,
  round(extract(epoch from (coalesce(i.acknowledged_at, now()) - i.detected_at)) / 60.0)::integer as mttd_minutes,
  round(extract(epoch from (coalesce(i.mitigated_at, i.resolved_at, now()) - i.detected_at)) / 60.0)::integer as mttm_minutes,
  round(extract(epoch from (coalesce(i.resolved_at, now()) - i.detected_at)) / 60.0)::integer as elapsed_minutes,
  (round(extract(epoch from (coalesce(i.mitigated_at, i.resolved_at, now()) - i.detected_at)) / 60.0)::integer - i.sla_target_minutes) as sla_drift_minutes
from public.incidents i;

grant select on public.incident_sla_summary to authenticated;

create or replace function public.compute_workspace_reliability(p_workspace_id bigint)
returns table (
  total_incidents integer,
  active_incidents integer,
  avg_mttd_minutes integer,
  avg_mttr_minutes integer,
  sla_breach_count integer,
  overdue_actions integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    count(*)::integer as total_incidents,
    count(*) filter (where i.status in ('Investigating', 'Mitigated', 'Postmortem'))::integer as active_incidents,
    coalesce(round(avg(extract(epoch from (coalesce(i.acknowledged_at, i.detected_at) - i.detected_at)) / 60.0)), 0)::integer as avg_mttd_minutes,
    coalesce(round(avg(extract(epoch from (coalesce(i.resolved_at, i.mitigated_at, now()) - i.detected_at)) / 60.0)), 0)::integer as avg_mttr_minutes,
    count(*) filter (
      where extract(epoch from (coalesce(i.mitigated_at, i.resolved_at, now()) - i.detected_at)) / 60.0 > i.sla_target_minutes
    )::integer as sla_breach_count,
    (
      select count(*)::integer
      from public.action_items a
      where a.workspace_id = p_workspace_id
        and a.status <> 'Done'
        and a.due_at < now()
    ) as overdue_actions
  from public.incidents i
  where i.workspace_id = p_workspace_id;
$$;

revoke execute on function public.compute_workspace_reliability(bigint) from public, anon;
grant execute on function public.compute_workspace_reliability(bigint) to authenticated;
