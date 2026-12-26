#!/usr/bin/env node
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const OUT_DIR = path.join(ROOT, 'docs', 'screenshots')
fs.mkdirSync(OUT_DIR, { recursive: true })

const PREVIEW_PORT = 4173
const CDP_PORT = 9233
const BASE_URL = `http://127.0.0.1:${PREVIEW_PORT}/`

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return true
    } catch {}
    await sleep(200)
  }
  throw new Error(`Timed out waiting for ${url}`)
}

class CdpClient {
  constructor(ws) {
    this.ws = ws
    this.id = 1
    this.pending = new Map()
    this.listeners = []

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data))
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(msg.error.message))
        else resolve(msg.result)
      } else if (msg.method) {
        for (const fn of this.listeners) fn(msg)
      }
    })
  }

  onEvent(fn) {
    this.listeners.push(fn)
  }

  send(method, params = {}) {
    const id = this.id++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (res.exceptionDetails) {
      throw new Error(`JS Eval failed: ${JSON.stringify(res.exceptionDetails)}`)
    }
    return res.result?.value
  }

  async screenshot(filename) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' })
    const outPath = path.join(OUT_DIR, filename)
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'))
    return outPath
  }
}

const preview = spawn(
  'npx',
  ['vite', 'preview', '--port', String(PREVIEW_PORT), '--strictPort', '--host', '127.0.0.1'],
  { cwd: ROOT, stdio: 'pipe' }
)

const chrome = spawn(
  '/usr/bin/google-chrome',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--window-size=1280,720',
    `--remote-debugging-port=${CDP_PORT}`,
    'about:blank',
  ],
  { stdio: 'pipe' }
)

const consoleErrors = []
const pageExceptions = []
const httpErrors = []
const captured = []

try {
  await waitForHttp(BASE_URL)
  await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/list`)

  const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()
  const pageTarget = targets.find((t) => t.type === 'page') ?? targets[0]
  if (!pageTarget?.webSocketDebuggerUrl) {
    throw new Error('Could not find Chrome CDP page WebSocket target.')
  }

  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', reject, { once: true })
  })

  const cdp = new CdpClient(ws)
  cdp.onEvent((msg) => {
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '))
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      pageExceptions.push(msg.params.exceptionDetails?.text ?? 'Uncaught exception')
    }
    if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
      httpErrors.push(`${msg.params.response.status} ${msg.params.response.url}`)
    }
  })

  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')
  await cdp.send('Network.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'light' }],
  })

  await cdp.send('Page.navigate', { url: BASE_URL })
  await sleep(1200)

  // Clear localStorage so every capture starts fresh
  await cdp.evalJs('localStorage.clear(); location.reload();')
  await sleep(1100)

  const clickByText = async (selector, text) => {
    const ok = await cdp.evalJs(`(() => {
      const els = [...document.querySelectorAll(${JSON.stringify(selector)})];
      const match = els.find(el => (el.textContent || '').trim().includes(${JSON.stringify(text)}));
      if (!match) return false;
      match.click();
      return true;
    })()`)
    if (!ok) throw new Error(`Button not found: ${selector} containing "${text}"`)
    await sleep(450)
  }

  const setInputValue = async (selector, value) => {
    await cdp.evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error('Input not found: ' + ${JSON.stringify(selector)});
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    })()`)
  }

  // 1. Command Board (Light)
  captured.push(await cdp.screenshot('01-command-board.png'))

  // 2. Declare Incident Native Dialog
  await clickByText('button', 'Declare Incident')
  await setInputValue('dialog[open] input[type="text"]', 'Checkout API elevated 502 errors in eu-west-1')
  await setInputValue('dialog[open] input[placeholder="checkout-api"]', 'checkout-api')
  await setInputValue(
    'dialog[open] textarea',
    '6.8% of EU checkout completions returned HTTP 502 during gateway canary rollout; zero order loss.'
  )
  await sleep(300)
  captured.push(await cdp.screenshot('02-declare-dialog.png'))

  // Close dialog without polluting seeded list, then inspect INC-418 Timeline Workspace
  await cdp.evalJs('document.querySelector("dialog[open]")?.close()')
  await sleep(300)
  await clickByText('button', 'Timeline')
  await sleep(300)
  captured.push(await cdp.screenshot('03-timeline-workspace.png'))

  // 4. Postmortem Studio (Blameless Linter Flagged)
  await clickByText('nav button', 'Postmortem Studio')
  await sleep(350)
  captured.push(await cdp.screenshot('04-postmortem-lint.png'))

  // 5. Postmortem Studio (After 1-Click Systemic Reframing)
  await clickByText('button', 'Apply Systemic Reframing')
  await sleep(400)
  captured.push(await cdp.screenshot('05-postmortem-clean.png'))

  // 6. Postmortem Studio (Structured JSON Output)
  await clickByText('button', 'Structured JSON')
  await sleep(350)
  captured.push(await cdp.screenshot('06-postmortem-json.png'))

  // 7. Action-Item SLA Escalation Tracker
  await clickByText('nav button', 'Action SLA Tracker')
  await sleep(350)
  captured.push(await cdp.screenshot('07-action-tracker.png'))

  // 8. Executive Reliability & Amplify Gen 3 RLS Matrix
  await clickByText('nav button', 'Exec Readiness & RLS')
  await sleep(350)
  await cdp.evalJs('window.scrollTo(0, 0)')
  await sleep(200)
  captured.push(await cdp.screenshot('08-exec-rls-dashboard.png'))

  // Scroll to bottom of Exec view to also capture RLS Policy Matrix directly
  await cdp.evalJs('window.scrollTo(0, document.body.scrollHeight)')
  await sleep(300)
  captured.push(await cdp.screenshot('09-amplify-rls-matrix.png'))

  // 10. Adaptive Dark Mode on Command Board
  await clickByText('nav button', 'Command Board')
  await cdp.evalJs('window.scrollTo(0, 0)')
  await sleep(200)
  await cdp.evalJs(`document.querySelector('button[aria-label="Switch to dark theme"]')?.click()`)
  await sleep(450)
  captured.push(await cdp.screenshot('10-dark-mode-board.png'))

  ws.close()

  const summary = {
    consoleErrors,
    pageExceptions,
    httpErrors,
    screenshotCount: captured.length,
    screenshots: captured.map((p) => path.relative(ROOT, p)),
  }
  console.log(JSON.stringify(summary, null, 2))

  if (consoleErrors.length || pageExceptions.length || httpErrors.length) {
    process.exitCode = 1
  }
} finally {
  chrome.kill('SIGKILL')
  preview.kill('SIGKILL')
  process.exit(process.exitCode ?? 0)
}
