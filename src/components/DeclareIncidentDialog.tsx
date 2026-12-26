import { useId, useState, type FormEvent } from 'react'
import { NativeDialog } from './NativeDialog'
import { recommendSlaTargetMinutes } from '../lib/analytics'
import type { CreateIncidentInput, Severity } from '../types'

interface DeclareIncidentDialogProps {
  open: boolean
  defaultCommander: string
  onClose: () => void
  onSubmit: (input: CreateIncidentInput) => Promise<void>
}

export function DeclareIncidentDialog({
  open,
  defaultCommander,
  onClose,
  onSubmit,
}: DeclareIncidentDialogProps) {
  const idPrefix = useId()
  const [title, setTitle] = useState('')
  const [service, setService] = useState('')
  const [severity, setSeverity] = useState<Severity>('SEV-2')
  const [commander, setCommander] = useState(defaultCommander)
  const [slaTargetMinutes, setSlaTargetMinutes] = useState<number>(120)
  const [customerImpact, setCustomerImpact] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSeverityChange = (next: Severity) => {
    setSeverity(next)
    setSlaTargetMinutes(recommendSlaTargetMinutes(next))
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await onSubmit({
        title: title.trim(),
        service: service.trim(),
        severity,
        commander: commander.trim() || defaultCommander,
        customerImpact: customerImpact.trim(),
        slaTargetMinutes,
      })
      setTitle('')
      setService('')
      setCustomerImpact('')
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <NativeDialog open={open} title="Declare Incident" onClose={onClose}>
      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor={`${idPrefix}-title`}>Incident summary</label>
          <span id={`${idPrefix}-title-hint`} className="field-hint">
            Concise symptom + affected region (4–180 characters).
          </span>
          <input
            id={`${idPrefix}-title`}
            className="text-input"
            type="text"
            required
            minLength={4}
            maxLength={180}
            aria-describedby={`${idPrefix}-title-hint`}
            placeholder="e.g. Checkout API elevated 502 errors in eu-central-1"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
          <div className="error-msg">Enter a clear incident title (at least 4 characters).</div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-service`}>Impacted service</label>
            <span id={`${idPrefix}-service-hint`} className="field-hint">
              Service slug (e.g. billing-api)
            </span>
            <input
              id={`${idPrefix}-service`}
              className="text-input"
              type="text"
              required
              minLength={2}
              maxLength={80}
              aria-describedby={`${idPrefix}-service-hint`}
              placeholder="checkout-api"
              value={service}
              onChange={(e) => setService(e.target.value)}
            />
            <div className="error-msg">Enter the impacted service name.</div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-severity`}>Severity tier</label>
            <span id={`${idPrefix}-severity-hint`} className="field-hint">
              Auto-sets mitigation SLA target
            </span>
            <select
              id={`${idPrefix}-severity`}
              className="select-input"
              aria-describedby={`${idPrefix}-severity-hint`}
              value={severity}
              onChange={(e) => handleSeverityChange(e.target.value as Severity)}
            >
              <option value="SEV-1">SEV-1 — Critical (45m SLA)</option>
              <option value="SEV-2">SEV-2 — Major (120m SLA)</option>
              <option value="SEV-3">SEV-3 — Minor (360m SLA)</option>
              <option value="SEV-4">SEV-4 — Low (1440m SLA)</option>
            </select>
          </div>
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor={`${idPrefix}-commander`}>Incident Commander</label>
            <input
              id={`${idPrefix}-commander`}
              className="text-input"
              type="text"
              required
              minLength={2}
              value={commander}
              onChange={(e) => setCommander(e.target.value)}
            />
            <div className="error-msg">Specify an incident commander.</div>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-sla`}>Mitigation SLA (minutes)</label>
            <input
              id={`${idPrefix}-sla`}
              className="text-input tabular"
              type="number"
              required
              min={5}
              max={10080}
              value={slaTargetMinutes}
              onChange={(e) => setSlaTargetMinutes(Math.max(5, Number(e.target.value) || 60))}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-impact`}>Customer impact statement</label>
          <span id={`${idPrefix}-impact-hint`} className="field-hint">
            Quantify affected traffic, latency, or user workflows.
          </span>
          <textarea
            id={`${idPrefix}-impact`}
            className="textarea-input"
            required
            minLength={8}
            aria-describedby={`${idPrefix}-impact-hint`}
            placeholder="e.g. 6.5% of checkout submissions timing out after 10s; order ledger integrity intact."
            value={customerImpact}
            onChange={(e) => setCustomerImpact(e.target.value)}
          />
          <div className="error-msg">Describe customer impact (at least 8 characters).</div>
        </div>

        <div className="dialog-footer" style={{ paddingInline: 0, paddingBottom: 0 }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Creating…' : 'Declare Incident'}
          </button>
        </div>
      </form>
    </NativeDialog>
  )
}
