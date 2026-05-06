# Agentic Builder

> Autonomous AI system that builds complete full-stack applications from a single idea. Surpasses Devin/Emergent with true multi-agent orchestration, real sandboxed execution, and a split chat + live file tree UI.

## Architecture

```
User Idea
    ↓
Orchestrator (Master Agent)
    ↓
┌─────────────────────────────────────┐
│ Architect → Planner → Backend Dev   │
│ Frontend Dev → Reviewer → Debugger  │
└─────────────────────────────────────┘
    ↓
Docker Sandbox (isolated execution)
    ↓
Split UI: Chat + File Tree + Terminal
```

## What makes this different

| Feature | Devin/Emergent | This |
|---|---|---|
| Multi-agent with distinct roles | ❌ | ✅ 6 specialized agents |
| Real sandboxed execution | Partial | ✅ Docker-in-Docker |
| Live file tree with Monaco editor | ❌ | ✅ |
| Editable files mid-build | ❌ | ✅ |
| Ask AI about project inline | ❌ | ✅ streaming chat |
| Build all target types | Web only | ✅ Web, Mobile, Extension, CLI |
| Self-hosted | ❌ | ✅ Docker Compose |
| Download project ZIP | ❌ | ✅ |

## Prerequisites

- Docker + Docker Compose v2
- An Anthropic API key ([get one](https://console.anthropic.com))

## Quick Start

```bash
# 1. Clone
git clone <repo-url>
cd agentic-builder

# 2. Configure
cp .env.example .env
# Open .env and set:
#   ANTHROPIC_API_KEY=your_key_here
#   JWT_SECRET=any_long_random_string
#   POSTGRES_PASSWORD=any_secure_password

# 3. Build sandbox image first
docker build -f docker/Dockerfile.sandbox -t sandbox-runner .

# 4. Start everything
docker-compose up --build

# 5. Open browser
open http://localhost:3000
```

## Usage

1. **Register** at `http://localhost:3000`
2. **Create a project** — name it, describe the idea in detail, pick a build target
3. **Click "Start Autonomous Build"**
4. Watch 6 AI agents work in real-time:
   - **Architect** defines stack + folder structure
   - **Planner** breaks it into ordered tasks
   - **Backend Dev** writes APIs, DB, auth
   - **Frontend Dev** builds the UI
   - **Reviewer** checks code quality
   - **Debugger** fixes any issues
5. Files appear live in the tree — click to view/edit in Monaco
6. Use the terminal tab to run commands in the sandbox
7. Ask questions in the "Ask AI" tab
8. Download the full project as ZIP when done

## Project Structure

```
agentic-builder/
├── backend/                 # Node.js + Express API
│   ├── src/
│   │   ├── agents/          # Orchestrator (6-agent loop)
│   │   ├── routes/          # auth, projects, agent, files
│   │   ├── services/        # sandbox, files, websocket
│   │   ├── db/              # PostgreSQL client + migrations
│   │   └── middleware/
│   └── Dockerfile
├── frontend/                # Next.js 14 App Router
│   └── src/
│       ├── app/             # pages: /, /auth, /dashboard, /build/[id]
│       ├── components/
│       │   ├── chat/        # ChatPanel + AgentBadge
│       │   ├── filetree/    # FileTree + CodeViewer (Monaco)
│       │   ├── terminal/    # TerminalPanel (xterm.js)
│       │   └── ui/          # BuildHeader + AgentStatusBar
│       ├── hooks/           # useWebSocket
│       ├── lib/             # api, store, buildStore, utils
│       └── types/
├── docker/
│   └── Dockerfile.sandbox   # Isolated execution environment
├── docker-compose.yml
└── .env.example
```

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | ✅ | Your Anthropic API key |
| `JWT_SECRET` | ✅ | Secret for JWT signing |
| `POSTGRES_PASSWORD` | ✅ | PostgreSQL password |
| `NEXT_PUBLIC_API_URL` | For production | Backend URL |
| `NEXT_PUBLIC_WS_URL` | For production | WebSocket URL |

## Production Deployment

For a public server, update `.env`:

```bash
NEXT_PUBLIC_API_URL=https://api.yourdomain.com
NEXT_PUBLIC_WS_URL=wss://api.yourdomain.com
```

Add a reverse proxy (Nginx/Caddy) in front of ports 3000 and 4000.

## Security Notes

- Sandbox containers run with `NetworkMode: none` — no internet access
- Memory capped at 512MB per sandbox execution
- CPU quota enforced
- Dangerous commands blocked at the API level
- JWT auth on all routes
- Rate limiting on auth endpoints

## Extending

**Add a new agent role:** Edit `backend/src/agents/orchestrator.ts` — add to `AGENT_PROMPTS` and insert a new phase in `run()`.

**Add a new build target:** Add to the `BUILD_TARGETS` array in `frontend/src/app/dashboard/page.tsx` and handle in the orchestrator's stack detection.
