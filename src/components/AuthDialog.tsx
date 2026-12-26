import { useId, useState, type FormEvent } from 'react'
import { NativeDialog } from './NativeDialog'
import { getAmplifyBackendConfig } from '../lib/amplifyAdapter'
import type { AuthSessionUser } from '../types'

interface AuthDialogProps {
  open: boolean
  user: AuthSessionUser | null
  onClose: () => void
  onSignIn: (email: string, password: string) => Promise<string | null>
  onSignUp: (email: string, password: string, name: string) => Promise<string | null>
  onSignOut: () => Promise<void>
}

export function AuthDialog({
  open,
  user,
  onClose,
  onSignIn,
  onSignUp,
  onSignOut,
}: AuthDialogProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const idPrefix = useId()
  const config = getAmplifyBackendConfig()

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg(null)
    setSubmitting(true)
    try {
      const err =
        mode === 'signup'
          ? await onSignUp(email.trim(), password, name.trim())
          : await onSignIn(email.trim(), password)
      if (err) {
        setErrorMsg(err)
      } else {
        setPassword('')
        onClose()
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <NativeDialog
      open={open}
      title={user ? 'AWS Amplify Gen 3 Session' : 'Sign In to Amplify Gen 3 Cloud'}
      onClose={onClose}
    >
      {!config.isConfigured ? (
        <div className="form-stack">
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            This preview is running in <strong>Local Interactive Sandbox</strong> mode because{' '}
            <code>AMPLIFY_BACKEND_URL</code> is not injected in this static environment.
          </p>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
            Deploy with <code>aws amplifygen3 deploy</code> (or run{' '}
            <code>aws amplifygen3 local run</code>) to automatically activate Managed PostgreSQL 17,
            Better Auth email/password sign-in, and per-tenant Row-Level Security (RLS).
          </p>
          <div className="dialog-footer" style={{ paddingInline: 0, paddingBottom: 0 }}>
            <button type="button" className="btn btn-primary" onClick={onClose} autoFocus>
              Continue in Sandbox
            </button>
          </div>
        </div>
      ) : user ? (
        <div className="form-stack">
          <div className="panel" style={{ padding: 14, background: 'var(--bg-surface-subtle)' }}>
            <div>
              <strong>{user.name}</strong>
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{user.email}</div>
            <div style={{ marginTop: 8 }}>
              <span className="badge badge-ok">Authenticated JWT • Role: {user.role}</span>
            </div>
          </div>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            All database reads and mutations are authorized via PostgreSQL 17 Row-Level Security
            scoped to your workspace memberships.
          </p>
          <div className="dialog-footer" style={{ paddingInline: 0, paddingBottom: 0 }}>
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={async () => {
                await onSignOut()
                onClose()
              }}
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        <form className="form-stack" onSubmit={handleSubmit}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'signin' ? 'btn-primary' : ''}`}
              onClick={() => {
                setMode('signin')
                setErrorMsg(null)
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'signup' ? 'btn-primary' : ''}`}
              onClick={() => {
                setMode('signup')
                setErrorMsg(null)
              }}
            >
              Create Account
            </button>
          </div>

          {mode === 'signup' && (
            <div className="field">
              <label htmlFor={`${idPrefix}-name`}>Full name</label>
              <span id={`${idPrefix}-name-hint`} className="field-hint">
                Displayed as incident commander and runbook verifier.
              </span>
              <input
                id={`${idPrefix}-name`}
                className="text-input"
                type="text"
                name="name"
                required
                minLength={2}
                autoComplete="name"
                aria-describedby={`${idPrefix}-name-hint`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
              <div className="error-msg">Enter at least 2 characters for your display name.</div>
            </div>
          )}

          <div className="field">
            <label htmlFor={`${idPrefix}-email`}>Work email</label>
            <span id={`${idPrefix}-email-hint`} className="field-hint">
              Format: you@company.com
            </span>
            <input
              id={`${idPrefix}-email`}
              className="text-input"
              type="email"
              name="email"
              required
              autoComplete="email"
              aria-describedby={`${idPrefix}-email-hint`}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus={mode === 'signin'}
            />
            <div className="error-msg">Enter a valid email address (e.g. sre@company.com).</div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-pwd`}>Password</label>
            <span id={`${idPrefix}-pwd-hint`} className="field-hint">
              Minimum 10 characters (enforced by amplify.jsonc backend.auth).
            </span>
            <input
              id={`${idPrefix}-pwd`}
              className="text-input"
              type="password"
              name="password"
              required
              minLength={10}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              aria-describedby={`${idPrefix}-pwd-hint`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div className="error-msg">Password must be at least 10 characters.</div>
          </div>

          {errorMsg && (
            <div role="alert" style={{ color: 'var(--danger)', fontSize: '0.84rem', fontWeight: 600 }}>
              {errorMsg}
            </div>
          )}

          <div className="dialog-footer" style={{ paddingInline: 0, paddingBottom: 0 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Authenticating…' : mode === 'signup' ? 'Create Account' : 'Sign In'}
            </button>
          </div>
        </form>
      )}
    </NativeDialog>
  )
}
