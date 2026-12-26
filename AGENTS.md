# PulseBrief — Engineering Guardrails & AWS Agent Toolkit Workflow

This repository was engineered using the **AWS Agent Toolkit (`aws-amplify` skill from `aws/agent-toolkit-for-aws`)** targeting **AWS Amplify Gen 3** (unified hosting + Managed Serverless PostgreSQL 17 + Better Auth + PostgREST Data API) and **Modern Web Guidance** accessibility/platform standards.

## AWS Amplify Gen 3 Architectural Rules Followed

1. **Single-File Platform Configuration (`amplify.jsonc`)**:
   - Valid JSONC (comments supported, zero trailing commas).
   - Uses `"spa_fallback": "/index.html"` for client-side view deep links without intercepting static `/assets/*` bundles.
   - Keeps `"emailAndPassword": { "enabled": true, "minPasswordLength": 10 }` explicitly set inside `backend.auth` so password sign-in is never silently disabled.
   - Omits `"*"` and `https://*.amplify.app` from `trustedOrigins` (Amplify automatically trusts each environment's own `amplify.app` and custom domains).
2. **Vite Build-Time Variable Injection (`vite.config.ts`)**:
   - Inlines `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` via Vite `define` without hardcoding credentials.
   - Leaves `server.port` unset so `aws amplifygen3 local run` allocates a free port cleanly with `--strictPort`.
3. **PostgreSQL 17 Migrations & Row-Level Security (`migrations/`)**:
   - Schema changes live exclusively in immutable timestamped SQL migrations (`migrations/20261226000100_create_pulsebrief_schema.sql`).
   - All tenant tables use `bigint generated always as identity` primary keys (preventing RLS key probing) and `owner_id text not null default auth.uid()`.
   - Every table enables RLS, has per-operation policies (`SELECT`, `INSERT`, `UPDATE` with both `USING` and `WITH CHECK`, `DELETE`), wraps `(select auth.uid())` for per-statement evaluation, indexes every foreign key & policy filter column, and grants least-privilege access to `authenticated` only.
   - Team membership helpers (`private.my_workspace_ids()`, `private.my_lead_workspace_ids()`) reside in the unexposed `private` schema with `SECURITY DEFINER` + `set search_path = ''` to prevent PostgreSQL `42P17` infinite recursion in RLS policies.
   - Analytics view (`public.incident_sla_summary`) explicitly declares `with (security_invoker = true)`, and `public.compute_workspace_reliability(bigint)` runs as `security invoker`.
4. **SDK Usage (`@aws-amplifygen3/backend-client-js`)**:
   - Uses `createClient(url, publishableKey)` in browser code and `createClientFromEnv()` in Node verification scripts (`scripts/check-rls.mjs`).
   - Calls `backend.auth.signUp.email`, `backend.auth.signIn.email`, `backend.auth.getSession`, `backend.auth.signOut`, `backend.from(...)`, and `backend.rpc(...)`.
   - Never mixes Amplify Gen 2 (`npx ampx`, `amplify/backend.ts`) and Gen 3 (`aws amplifygen3`, `amplify.jsonc`) CLIs.

## Modern Web Platform Standards Followed

- **Adaptive Color Scheme**: `<meta name="color-scheme" content="light dark">` with inline FOUC-prevention bootstrap, CSS `light-dark()` tokens, and a two-state header override toggle that cleanly reverts to OS preference.
- **Native `<dialog>` Modals**: Opened via `showModal()`, `overscroll-behavior: contain` on `dialog:modal` and `dialog::backdrop`, `closedby="any"` + pointer light-dismiss fallback, `<h1>` dialog title via `aria-labelledby`.
- **Responsive Accessible Tables**: Semantic `<table>`/`<caption>`/`<th scope="col|row">` inside `role="region" tabindex="0"` container-queried wrappers (`@container (width < 640px)` stacked cards).
- **Deferred Form Validation**: Standard HTML5 constraints + `:user-invalid` / `:user-valid` feedback + hints above inputs + synced `aria-invalid` and a centralized polite `aria-live` announcer.
