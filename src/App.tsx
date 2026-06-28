import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { runAgent, type ChatRole, type UIStep } from './lib/agent'

interface UIMessage {
  id: string
  role: Exclude<ChatRole, 'system'>
  content: string
  steps: UIStep[]
}

const MODELS = ['gpt-4o-mini', 'gpt-4o']
const KEY_STORAGE = 'react-agent-chat:openai-key'
const DEFAULT_SYSTEM =
  'You are a concise, helpful assistant. Use the available tools (calculate, get_current_time) when they help you answer accurately.'

function App() {
  const envKey =
    (import.meta.env as Record<string, string | undefined>).VITE_OPENAI_API_KEY ?? ''

  const [apiKey, setApiKey] = useState<string>(
    () => localStorage.getItem(KEY_STORAGE) ?? envKey,
  )
  const [showKey, setShowKey] = useState(false)
  const [model, setModel] = useState(MODELS[0])
  const [temperature, setTemperature] = useState(0.7)
  const [system, setSystem] = useState(DEFAULT_SYSTEM)
  const [showSettings, setShowSettings] = useState(false)
  const [messages, setMessages] = useState<UIMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages])

  const saveKey = (value: string) => {
    setApiKey(value)
    if (value) localStorage.setItem(KEY_STORAGE, value)
    else localStorage.removeItem(KEY_STORAGE)
  }

  const send = async () => {
    const text = input.trim()
    if (!text || busy) return
    if (!apiKey.trim()) {
      setError('Enter your OpenAI API key first.')
      return
    }
    setError('')

    const userMsg: UIMessage = { id: crypto.randomUUID(), role: 'user', content: text, steps: [] }
    const assistantId = crypto.randomUUID()
    const assistantMsg: UIMessage = { id: assistantId, role: 'assistant', content: '', steps: [] }
    const history = [...messages, userMsg].map((m) => ({ role: m.role, content: m.content }))

    setMessages((prev) => [...prev, userMsg, assistantMsg])
    setInput('')
    setBusy(true)

    try {
      await runAgent({
        apiKey: apiKey.trim(),
        model,
        temperature,
        system,
        history,
        callbacks: {
          onToken: (tok) =>
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + tok } : m)),
            ),
          onStep: (step) =>
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, steps: [...m.steps, step] } : m)),
            ),
        },
      })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Request failed'
      setError(msg)
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId && !m.content ? { ...m, content: `⚠️ ${msg}` } : m)),
      )
    } finally {
      setBusy(false)
    }
  }

  const onKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send()
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">🤖</span>
          <div>
            <h1>React Agent Chat</h1>
            <p>BYOK · streaming · tool-calling agent</p>
          </div>
        </div>
        <button className="ghost" onClick={() => setShowSettings((v) => !v)}>
          {showSettings ? 'Close settings' : 'Settings'}
        </button>
      </header>

      <div className="keybar">
        <input
          type={showKey ? 'text' : 'password'}
          placeholder="Paste your OpenAI API key (sk-…)"
          value={apiKey}
          onChange={(e) => saveKey(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
        <button className="ghost" onClick={() => setShowKey((v) => !v)}>
          {showKey ? 'Hide' : 'Show'}
        </button>
      </div>

      {showSettings && (
        <div className="settings">
          <label>
            Model
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              {MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label>
            Temperature: {temperature.toFixed(1)}
            <input
              type="range"
              min={0}
              max={2}
              step={0.1}
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
            />
          </label>
          <label className="full">
            System prompt
            <textarea value={system} onChange={(e) => setSystem(e.target.value)} rows={3} />
          </label>
        </div>
      )}

      <div className="messages" ref={listRef}>
        {messages.length === 0 && (
          <div className="empty">
            <p>
              Ask me anything. Try:{' '}
              <em>“What is (123 * 7) + 19, and what time is it right now?”</em>
            </p>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.role}`}>
            <div className="avatar">{m.role === 'user' ? '🧑' : '🤖'}</div>
            <div className="bubble">
              {m.steps.length > 0 && (
                <div className="steps">
                  {m.steps.map((s, idx) => (
                    <div className="step" key={idx}>
                      <span className="step-tool">🛠 {s.tool}</span>
                      <code className="step-io">{s.args || '{}'}</code>
                      <span className="step-arrow">→</span>
                      <code className="step-io">{s.result}</code>
                    </div>
                  ))}
                </div>
              )}
              <div className="content">
                {m.content ||
                  (m.role === 'assistant' && busy ? <span className="typing">▋</span> : null)}
              </div>
            </div>
          </div>
        ))}
      </div>

      {error && <div className="error">⚠️ {error}</div>}

      <div className="composer">
        <textarea
          value={input}
          placeholder="Type a message…  (Enter to send · Shift+Enter for newline)"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          rows={2}
        />
        <button className="send" onClick={() => void send()} disabled={busy || !input.trim()}>
          {busy ? '…' : 'Send'}
        </button>
      </div>
    </div>
  )
}

export default App
