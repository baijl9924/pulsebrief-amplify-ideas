#!/usr/bin/env node
/**
 * AWS Amplify Gen 3 Row-Level Security (RLS) Verification Script
 * Modeled directly on the AWS Agent Toolkit `aws-amplify` skill verification recipe.
 *
 * Usage (local stack):
 *   AMPLIFY_BACKEND_URL=http://localhost:3001 \
 *   AMPLIFY_BACKEND_PUBLISHABLE_KEY=hpk_v1.local \
 *   CHECK_LOGIN_PASSWORD="$(openssl rand -base64 18)" \
 *   node scripts/check-rls.mjs
 *
 * IMPORTANT: Run only against the local stack or a preview environment — never production.
 * Delete both printed test users afterwards using:
 *   aws amplifygen3 local backend user delete --email <email> --yes
 */
import { createClientFromEnv } from '@aws-amplifygen3/backend-client-js'

const password = process.env.CHECK_LOGIN_PASSWORD
if (!password || password.length < 10) {
  console.error('CHECK_LOGIN_PASSWORD env var must be set (min 10 chars).')
  process.exit(2)
}

async function createSignedInUser(tag) {
  const client = createClientFromEnv()
  const email = `pulsebrief-rls-${tag}-${Date.now()}@example.com`
  console.log('Created throwaway test user:', email)

  const signUp = await client.auth.signUp.email({
    email,
    password,
    name: `RLS Check ${tag.toUpperCase()}`,
  })
  if (signUp.error) throw new Error(`signUp(${tag}) failed: ${signUp.error.message}`)

  const signIn = await client.auth.signIn.email({ email, password })
  if (signIn.error) throw new Error(`signIn(${tag}) failed: ${signIn.error.message}`)

  return { client, email }
}

const userA = await createSignedInUser('alpha')
const userB = await createSignedInUser('beta')

const slug = `rls-check-${Date.now()}`
const wsRes = await userA.client
  .from('workspaces')
  .insert({ name: 'Tenant Alpha SRE', slug })
  .select()
  .single()

if (wsRes.error || !wsRes.data) {
  throw new Error(`Workspace insert failed: ${wsRes.error?.code} ${wsRes.error?.message}`)
}

const workspaceId = wsRes.data.id

const incRes = await userA.client
  .from('incidents')
  .insert({
    workspace_id: workspaceId,
    incident_key: 'INC-RLS-1',
    title: 'Tenant Isolation Canary Incident',
    service: 'auth-gateway',
    severity: 'SEV-2',
    status: 'Investigating',
    commander: 'RLS Harness',
    customer_impact: 'Synthetic tenant isolation verification record',
    sla_target_minutes: 60,
  })
  .select()
  .single()

if (incRes.error || !incRes.data) {
  throw new Error(`Incident insert failed: ${incRes.error?.code} ${incRes.error?.message}`)
}

try {
  const ownRows = (await userA.client.from('incidents').select('id, incident_key').eq('id', incRes.data.id)).data?.length ?? 0
  const crossTenantRows = (await userB.client.from('incidents').select('id, incident_key').eq('id', incRes.data.id)).data?.length ?? 0
  const anonRes = await createClientFromEnv().from('incidents').select('id, incident_key').eq('id', incRes.data.id)
  const anonRows = anonRes.data?.length ?? 0

  const passed = ownRows === 1 && crossTenantRows === 0 && anonRows === 0
  console.log(
    JSON.stringify(
      {
        ownRows,
        crossTenantRows,
        anonRows,
        anonErrorCode: anonRes.error?.code ?? null,
        status: passed ? 'OK' : 'FAIL',
      },
      null,
      2
    )
  )
  process.exitCode = passed ? 0 : 1
} finally {
  await userA.client.from('workspaces').delete().eq('id', workspaceId)
  console.log('Cleanup reminder: delete test users', userA.email, 'and', userB.email)
}
