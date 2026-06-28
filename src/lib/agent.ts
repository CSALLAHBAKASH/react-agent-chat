import OpenAI from 'openai'
import { toolDefs, runTool } from './tools'

export type ChatRole = 'system' | 'user' | 'assistant'

export interface UIStep {
  tool: string
  args: string
  result: string
}

export interface AgentCallbacks {
  onToken: (text: string) => void
  onStep: (step: UIStep) => void
}

export interface RunAgentParams {
  apiKey: string
  model: string
  temperature: number
  system: string
  history: { role: ChatRole; content: string }[]
  callbacks: AgentCallbacks
}

const MAX_STEPS = 5

// Runs a streaming, multi-step agent entirely in the browser (BYOK).
// Each step streams tokens; if the model emits tool calls, they are executed
// locally and fed back, then the loop continues until a plain answer is produced.
export async function runAgent(params: RunAgentParams): Promise<string> {
  const { apiKey, model, temperature, system, history, callbacks } = params
  const client = new OpenAI({ apiKey, dangerouslyAllowBrowser: true })

  // `any` keeps us decoupled from SDK message-shape churn across versions.
  const messages: any[] = [{ role: 'system', content: system }, ...history]
  let finalText = ''

  for (let step = 0; step < MAX_STEPS; step++) {
    const stream: any = await client.chat.completions.create({
      model,
      temperature,
      messages,
      tools: toolDefs as any,
      stream: true,
    })

    let content = ''
    const calls: { id: string; name: string; args: string }[] = []

    for await (const chunk of stream) {
      const delta = chunk.choices?.[0]?.delta
      if (!delta) continue

      if (delta.content) {
        content += delta.content
        callbacks.onToken(delta.content)
      }

      if (delta.tool_calls) {
        for (const tc of delta.tool_calls) {
          const idx: number = tc.index ?? 0
          if (!calls[idx]) calls[idx] = { id: '', name: '', args: '' }
          if (tc.id) calls[idx].id = tc.id
          if (tc.function?.name) calls[idx].name += tc.function.name
          if (tc.function?.arguments) calls[idx].args += tc.function.arguments
        }
      }
    }

    const toolCalls = calls.filter(Boolean)

    // No tool calls => this streamed content is the final answer.
    if (toolCalls.length === 0) {
      messages.push({ role: 'assistant', content })
      return content
    }

    // Record the assistant's tool-call request, then execute each tool locally.
    messages.push({
      role: 'assistant',
      content: content || null,
      tool_calls: toolCalls.map((t) => ({
        id: t.id,
        type: 'function',
        function: { name: t.name, arguments: t.args },
      })),
    })

    for (const t of toolCalls) {
      const result = runTool(t.name, t.args)
      callbacks.onStep({ tool: t.name, args: t.args, result })
      messages.push({ role: 'tool', tool_call_id: t.id, content: result })
    }
  }

  // Safety net if MAX_STEPS is reached: stream one final answer without tools.
  const finalStream: any = await client.chat.completions.create({
    model,
    temperature,
    messages,
    stream: true,
  })
  for await (const chunk of finalStream) {
    const token = chunk.choices?.[0]?.delta?.content
    if (token) {
      finalText += token
      callbacks.onToken(token)
    }
  }
  return finalText
}
