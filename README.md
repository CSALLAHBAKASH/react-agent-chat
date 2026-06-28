---
title: React Agent Chat
emoji: 🤖
colorFrom: indigo
colorTo: purple
sdk: static
app_build_command: npm run build
app_file: dist/index.html
pinned: false
short_description: BYOK client-side OpenAI agent chat (Vite + React)
---

# React Agent Chat (Vite + React + TypeScript)

A **no-backend, bring-your-own-key (BYOK)** agentic chat app. It calls the OpenAI
Chat Completions API **directly from the browser**, streams responses token-by-token,
and runs a **client-side tool-calling agent loop** (the model can call local tools and
use their results before answering).

> Because it is BYOK, your API key never leaves your browser — it is stored in
> `localStorage` and sent only to OpenAI. This is great for demos and local tools; do
> not ship a shared/secret key this way.

## Features
- 🔑 BYOK: paste your OpenAI key in the UI (persisted in `localStorage`).
- ⚡ Streaming responses (token-by-token).
- 🛠 Agentic tool-calling loop (up to 5 steps) with two built-in tools:
  - `calculate` — safe arithmetic evaluator (no `eval`).
  - `get_current_time` — current local date/time.
- 🎛 Model selector (`gpt-4o-mini` default, `gpt-4o`), editable system prompt, temperature.
- 🧩 Tool calls and their results are shown inline as agent "steps".

## Prerequisites
- Node.js 18+ (developed on Node 26).
- An OpenAI API key: https://platform.openai.com/api-keys

## Setup
```bash
npm install
```

(Optional) provide a default key for development:
```bash
cp .env.example .env
# then edit .env and set VITE_OPENAI_API_KEY=sk-...
```
You can skip this and just paste your key into the app instead.

## Run (development)
```bash
npm run dev
```
Open the printed URL (default http://localhost:5173), paste your OpenAI key, and chat.

## Production build
```bash
npm run build     # type-checks (tsc -b) and bundles with Vite into dist/
npm run preview   # serve the production build locally
```

## How the agent works
1. Your messages + the system prompt are sent to OpenAI with the tool definitions.
2. The response is streamed. If the model requests tool calls, the app executes them
   locally (`src/lib/tools.ts`), appends the results, and calls the model again.
3. This repeats until the model returns a plain answer (max 5 steps), which is streamed
   into the chat. Each tool call/result is rendered as a step above the answer.

Try: *"What is (123 * 7) + 19, and what time is it right now?"* — the model will call
`calculate` and `get_current_time`, then summarize.

## Architecture (tree)
Top-down module / data-flow tree: the HTML mount point loads the entry, which loads the
styles and the root component; `App.tsx` owns all state, renders the UI sections, and drives
the agent loop, which uses the tools and the browser OpenAI client.

```mermaid
graph TD
  A["index.html — div#root"] --> B["src/main.tsx — bootstraps React, imports CSS"]
  B --> C["src/index.css — theme + global styles"]
  B --> D["src/App.tsx — root component, owns ALL state"]
  D --> E["UI sections (inline in App.tsx)"]
  E --> E1["ApiKeyBar — text box + Show/Hide button"]
  E --> E2["Settings — model select, temperature, system prompt"]
  E --> E3["Messages — bubbles + tool 'step' badges"]
  E --> E4["Composer — text box + Send button"]
  D --> F["src/lib/agent.ts — runAgent() streaming loop"]
  F --> G["src/lib/tools.ts — toolDefs, runTool, safeCalculate"]
  F --> H["openai SDK — browser client (BYOK)"]
```

Suggested build order — shell top-down, logic bottom-up, meet at the Send handler:

```mermaid
flowchart LR
  P1["1 · Shell<br/>index.html → main.tsx → index.css → App.tsx"] --> P2["2 · Vertical slice<br/>state → Composer (textbox + Send) → Messages → ApiKeyBar"]
  P2 --> P3["3 · Logic bottom-up<br/>tools.ts → agent.ts client → stream + tool loop"]
  P3 --> P4["4 · Wire + polish<br/>Send → runAgent → render steps → settings/errors → full CSS"]
```

## Project structure
```
react-agent-chat/
├── index.html
├── src/
│   ├── main.tsx          # React entry
│   ├── App.tsx           # UI: key bar, settings, chat, streaming + steps
│   ├── index.css         # Styles (dark theme)
│   └── lib/
│       ├── agent.ts      # Streaming, multi-step tool-calling loop
│       └── tools.ts      # Tool schemas + safe executors
├── .env.example
└── package.json
```

## Deploy to Hugging Face Spaces
This is a static single-page app, so it deploys as a **Static** Space. The YAML block at the
top of this file configures it: Hugging Face runs `app_build_command` (`npm run build`) and
serves the built `app_file` (`dist/index.html`). No secrets are needed — each visitor enters
their own OpenAI key in the UI (BYOK).

### Prerequisites
- A Hugging Face account: https://huggingface.co/join
- The `hf` CLI: `brew install hf` (or `pip install -U huggingface_hub`), then `hf auth login`.

### 1. Create the Space
```bash
hf repo create <username>/react-agent-chat --type space --space-sdk static
```

### 2. Upload the source
Hugging Face builds the app for you, so upload the **source** (not `dist/`). From the project root:
```bash
hf upload <username>/react-agent-chat . . --repo-type=space \
  --exclude "node_modules/*" --exclude "dist/*" --exclude ".env"
```
(The CLI does not always honor `.gitignore`, so excluding `node_modules`/`dist` keeps the upload small.)

### 3. Watch the build, then open the app
```bash
hf spaces logs <username>/react-agent-chat --build   # build logs
```
Once the build finishes, the app is live at:
```
https://<username>-react-agent-chat.hf.space
```
Open it, paste your OpenAI key, and chat.

### Notes
- The build command and entry come from `app_build_command: npm run build` and
  `app_file: dist/index.html` in the YAML header above.
- The app calls OpenAI directly from the browser (BYOK); the Chat Completions endpoint
  supports browser CORS, so no proxy is required.
- To update the Space later, re-run the `hf upload` command from step 2.

## Troubleshooting
- **"Enter your OpenAI API key first."** — paste a valid `sk-...` key in the top bar.
- **401 / invalid key** — the key is wrong, revoked, or lacks access to the model.
- **CORS errors** — this app uses the Chat Completions endpoint, which supports direct
  browser calls. If you switch to another endpoint/provider that blocks browser CORS,
  you'll need a small backend proxy.
- **Rate limits (429)** — slow down or check your OpenAI usage limits.
