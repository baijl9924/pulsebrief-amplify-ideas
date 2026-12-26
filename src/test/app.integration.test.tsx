import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../App'

describe('PulseBrief UI — End-to-End Integration Flows', () => {
  beforeEach(() => {
    window.localStorage.clear()
    let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'color-scheme'
      document.head.appendChild(meta)
    }
    meta.content = 'light dark'
  })

  it('renders Command Board KPIs and seeded operational incidents', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: /Incident Command Board/i })).toBeInTheDocument()
    expect(screen.getByText('INC-418')).toBeInTheDocument()
    expect(screen.getByText('INC-421')).toBeInTheDocument()
    expect(screen.getByText('payments-webhooks')).toBeInTheDocument()
  })

  it('filters incidents by search query and severity tier', () => {
    render(<App />)
    const search = screen.getByLabelText(/Search incidents/i)
    fireEvent.change(search, { target: { value: 'identity-edge' } })
    expect(screen.getByText('INC-421')).toBeInTheDocument()
    expect(screen.queryByText('INC-418')).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: '' } })
    const sevSelect = screen.getByLabelText(/Filter by severity/i)
    fireEvent.change(sevSelect, { target: { value: 'SEV-1' } })
    expect(screen.getByText('INC-418')).toBeInTheDocument()
    expect(screen.queryByText('INC-421')).not.toBeInTheDocument()
  })

  it('declares a new incident via native dialog and appends a timeline event', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Declare Incident/i }))

    const dialog = screen.getByRole('dialog', { name: /Declare Incident/i })
    const titleInput = within(dialog).getByLabelText(/Incident summary/i)
    const serviceInput = within(dialog).getByLabelText(/Impacted service/i)
    const impactInput = within(dialog).getByLabelText(/Customer impact statement/i)

    fireEvent.change(titleInput, { target: { value: 'Checkout API 502 spike in eu-west-1' } })
    fireEvent.change(serviceInput, { target: { value: 'checkout-api' } })
    fireEvent.change(impactInput, { target: { value: '8% of EU checkout completions failed over 12 minutes.' } })

    fireEvent.click(within(dialog).getByRole('button', { name: /^Declare Incident$/i }))

    // Automatically navigates into Timeline Workspace for the newly created INC-422
    expect(await screen.findByRole('heading', { level: 1, name: /Checkout API 502 spike/i })).toBeInTheDocument()
    expect(screen.getByText('INC-422')).toBeInTheDocument()

    // Append a timeline observation
    const obsInput = screen.getByLabelText(/Event observation/i)
    fireEvent.change(obsInput, { target: { value: 'Scaled upstream checkout workers from 12 to 36 replicas.' } })
    fireEvent.click(screen.getByRole('button', { name: /Append Timeline Event/i }))

    expect(
      await screen.findByText(/Scaled upstream checkout workers from 12 to 36 replicas/i)
    ).toBeInTheDocument()
  })

  it('detects blame phrasing in Postmortem Studio and applies 1-click systemic reframing', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /^Postmortem Studio$/i }))

    expect(screen.getByText(/Blameless Language Linter — 1 Suggestion/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Apply Systemic Reframing/i }))

    expect(await screen.findByText(/Blameless Language Linter — Clean/i)).toBeInTheDocument()

    // Switch to Structured JSON view
    fireEvent.click(screen.getByRole('button', { name: /Structured JSON/i }))
    expect(screen.getByText(/pulsebrief\.postmortem\.v1/i)).toBeInTheDocument()
  })

  it('enforces Lead vs Responder RBAC on Action SLA escalation controls', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Action SLA Tracker/i }))

    const escalateButtons = screen.getAllByRole('button', { name: /Escalate/i })
    expect(escalateButtons[0]).not.toBeDisabled()

    // Switch to Responder role
    const roleSelect = screen.getByLabelText(/Role:/i)
    fireEvent.change(roleSelect, { target: { value: 'Responder' } })

    const updatedEscalateButtons = screen.getAllByRole('button', { name: /Escalate/i })
    expect(updatedEscalateButtons[0]).toBeDisabled()
  })

  it('renders Executive Reliability Scorecard and PostgreSQL 17 RLS policy matrix', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Exec Readiness & RLS/i }))
    expect(screen.getByRole('heading', { level: 1, name: /Executive Reliability/i })).toBeInTheDocument()
    expect(screen.getByText('public.incidents')).toBeInTheDocument()
    expect(screen.getByText('public.action_items')).toBeInTheDocument()
    expect(screen.getByText('public.workspace_members')).toBeInTheDocument()
  })

  it('updates <meta name="color-scheme"> when toggling dark/light theme', () => {
    render(<App />)
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!
    expect(meta.content).toBe('light dark')

    const toggleBtn = screen.getByRole('button', { name: /Switch to dark theme/i })
    fireEvent.click(toggleBtn)
    expect(meta.content).toBe('dark')

    const toggleBackBtn = screen.getByRole('button', { name: /Switch to light theme/i })
    fireEvent.click(toggleBackBtn)
    expect(meta.content).toBe('light dark')
  })
})
