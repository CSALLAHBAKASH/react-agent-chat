// Tool definitions and safe executors used by the client-side agent loop.

// JSON-schema function definitions advertised to the OpenAI model.
export const toolDefs = [
  {
    type: 'function',
    function: {
      name: 'calculate',
      description:
        'Evaluate a basic arithmetic expression and return the numeric result. Supports + - * / and parentheses.',
      parameters: {
        type: 'object',
        properties: {
          expression: {
            type: 'string',
            description: 'Arithmetic expression, e.g. "(2 + 3) * 4"',
          },
        },
        required: ['expression'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_current_time',
      description: 'Get the current local date and time.',
      parameters: { type: 'object', properties: {} },
    },
  },
]

// Safe arithmetic evaluator (recursive descent) — intentionally avoids eval().
// Supports +, -, *, /, parentheses, unary +/-, and decimal numbers.
export function safeCalculate(expression: string): number {
  const s = expression
  let i = 0
  const skip = () => {
    while (i < s.length && /\s/.test(s[i])) i++
  }

  const parseExpr = (): number => {
    let v = parseTerm()
    skip()
    while (s[i] === '+' || s[i] === '-') {
      const op = s[i++]
      const r = parseTerm()
      v = op === '+' ? v + r : v - r
      skip()
    }
    return v
  }

  const parseTerm = (): number => {
    let v = parseFactor()
    skip()
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i++]
      const r = parseFactor()
      v = op === '*' ? v * r : v / r
      skip()
    }
    return v
  }

  const parseFactor = (): number => {
    skip()
    if (s[i] === '+') {
      i++
      return parseFactor()
    }
    if (s[i] === '-') {
      i++
      return -parseFactor()
    }
    if (s[i] === '(') {
      i++
      const v = parseExpr()
      skip()
      if (s[i] !== ')') throw new Error('Expected ")"')
      i++
      return v
    }
    const start = i
    while (i < s.length && /[0-9.]/.test(s[i])) i++
    if (start === i) throw new Error('Unexpected character in expression')
    const num = Number(s.slice(start, i))
    if (Number.isNaN(num)) throw new Error('Invalid number')
    return num
  }

  const result = parseExpr()
  skip()
  if (i !== s.length) throw new Error('Unexpected trailing input')
  return result
}

// Execute a named tool with JSON-string arguments; returns a JSON string result.
export function runTool(name: string, argsJson: string): string {
  let args: Record<string, unknown> = {}
  try {
    args = argsJson ? JSON.parse(argsJson) : {}
  } catch {
    args = {}
  }

  if (name === 'calculate') {
    try {
      const expression = String(args.expression ?? '')
      const result = safeCalculate(expression)
      return JSON.stringify({ expression, result })
    } catch (e) {
      return JSON.stringify({ error: e instanceof Error ? e.message : 'calculation failed' })
    }
  }

  if (name === 'get_current_time') {
    return JSON.stringify({ now: new Date().toLocaleString() })
  }

  return JSON.stringify({ error: `Unknown tool: ${name}` })
}
