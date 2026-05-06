import Groq from "groq-sdk";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { EventEmitter } from "events";
import { query } from "../db/client";
import { SandboxService } from "../services/sandbox";
import { FileService } from "../services/files";

// ── AI Clients ─────────────────────────────────────────────────────────────
// Groq  → all 6 agents (Llama 3.3 70B @ ~800 tok/s, free tier)
// Gemini → inline chat panel (1M context window, free tier)
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const genai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export type AgentRole = "architect" | "planner" | "backend" | "frontend" | "reviewer" | "debugger";
export type EventType = "thinking" | "plan" | "code" | "file_created" | "terminal" | "error" | "done" | "agent_switch";

export interface AgentEvent {
  agent: AgentRole;
  type: EventType;
  content: string;
  metadata?: Record<string, unknown>;
}

interface ProjectMemory {
  projectId: string;
  idea: string;
  buildTarget: string;
  stack: Record<string, string>;
  folderStructure: string[];
  filesCreated: string[];
  dependencies: Record<string, string[]>;
  completedTasks: string[];
  pendingTasks: string[];
  errors: string[];
}

const AGENT_PROMPTS: Record<AgentRole, string> = {
  architect: `You are the SYSTEM ARCHITECT in an autonomous full-stack builder.
Your job: analyze the project idea and define the complete technical architecture.
Output a JSON object with: { stack, folderStructure, services, buildTarget, reasoning }
Be decisive. No maybes. Pick the best stack and commit.`,

  planner: `You are the TASK PLANNER in an autonomous full-stack builder.
Given the architecture, produce an ordered list of implementation tasks.
Output JSON: { tasks: [{id, title, agent, description, dependencies}] }
Tasks must be atomic, ordered by dependency, and cover the entire project.`,

  backend: `You are the BACKEND ENGINEER in an autonomous full-stack builder.
Write complete, production-ready backend files. No placeholders. No pseudo-code.
Output JSON: { files: [{path, content, language}], commands: string[] }
Rules: secure auth, proper error handling, validated inputs, clean architecture.`,

  frontend: `You are the FRONTEND ENGINEER in an autonomous full-stack builder.
Write complete, production-ready frontend code. Clean, responsive, modern UI.
Output JSON: { files: [{path, content, language}] }
Rules: no placeholder text, working API integration, proper TypeScript types.`,

  reviewer: `You are the CODE REVIEWER in an autonomous full-stack builder.
Review all generated code for bugs, security issues, and quality problems.
Output JSON: { issues: [{file, line, severity, description, fix}], approved: boolean }`,

  debugger: `You are the DEBUGGER in an autonomous full-stack builder.
Given an error or failing code, identify the root cause and produce a fix.
Output JSON: { rootCause: string, fix: string, filesToUpdate: [{path, content}] }`,
};

export class AgentOrchestrator extends EventEmitter {
  private sandbox: SandboxService;
  private fileService: FileService;
  private memory: ProjectMemory;
  private sessionId: string;

  constructor(
    private projectId: string,
    private idea: string,
    private buildTarget: string,
    sessionId: string
  ) {
    super();
    this.sandbox = new SandboxService(projectId);
    this.fileService = new FileService(projectId);
    this.sessionId = sessionId;
    this.memory = {
      projectId,
      idea,
      buildTarget,
      stack: {},
      folderStructure: [],
      filesCreated: [],
      dependencies: {},
      completedTasks: [],
      pendingTasks: [],
      errors: [],
    };
  }

  private emit_event(event: AgentEvent) {
    this.emit("event", event);
    this.saveEvent(event).catch(console.error);
  }

  private async saveEvent(event: AgentEvent) {
    await query(
      `INSERT INTO agent_events (session_id, agent, event_type, payload) VALUES ($1, $2, $3, $4)`,
      [this.sessionId, event.agent, event.type, JSON.stringify({ content: event.content, metadata: event.metadata })]
    ).catch(() => {});
  }

  // ── GROQ: powers all 6 agents (Llama 3.3 70B, ~800 tok/s) ────────────────
  private async callAgent(role: AgentRole, userMessage: string): Promise<string> {
    this.emit_event({ agent: role, type: "agent_switch", content: `${role} agent activated` });

    const stream = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      max_tokens: 8192,
      stream: true,
      messages: [
        {
          role: "system",
          content: AGENT_PROMPTS[role],
        },
        {
          role: "user",
          content: `PROJECT MEMORY:\n${JSON.stringify(this.memory, null, 2)}\n\nTASK:\n${userMessage}`,
        },
      ],
    });

    let full = "";
    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content || "";
      full += text;
      if (text) this.emit_event({ agent: role, type: "thinking", content: text });
    }
    return full;
  }

  // ── GEMINI: powers the chat panel (1M context, great for Q&A over files) ──
  async callGeminiChat(
    systemPrompt: string,
    userMessage: string
  ): Promise<AsyncGenerator<string>> {
    const model = genai.getGenerativeModel({
      model: "gemini-1.5-pro",
      systemInstruction: systemPrompt,
    });

    const result = await model.generateContentStream(userMessage);

    async function* gen() {
      for await (const chunk of result.stream) {
        const text = chunk.text();
        if (text) yield text;
      }
    }

    return gen();
  }

  private parseJSON<T>(text: string): T | null {
    try {
      const match = text.match(/```json\s*([\s\S]*?)```/) || text.match(/(\{[\s\S]*\})/);
      if (match) return JSON.parse(match[1]) as T;
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  }

  async run() {
    try {
      await this.sandbox.init();

      // ── PHASE 1: ARCHITECT ──────────────────────────────────────────
      this.emit_event({ agent: "architect", type: "thinking", content: "Analyzing project requirements..." });
      const archResult = await this.callAgent(
        "architect",
        `Design the complete architecture for: "${this.idea}"\nBuild target: ${this.buildTarget}`
      );
      const arch = this.parseJSON<{ stack: Record<string, string>; folderStructure: string[]; services: string[]; reasoning: string }>(archResult);
      if (arch) {
        this.memory.stack = arch.stack || {};
        this.memory.folderStructure = arch.folderStructure || [];
        await this.fileService.updateStack(arch.stack || {});
        this.emit_event({ agent: "architect", type: "plan", content: `Stack: ${JSON.stringify(arch.stack)}`, metadata: { arch } });
      }

      // ── PHASE 2: PLANNER ──────────────────────────────────────────
      const planResult = await this.callAgent(
        "planner",
        `Create an ordered task list to implement: "${this.idea}"\nArchitecture: ${JSON.stringify(arch)}`
      );
      const plan = this.parseJSON<{ tasks: { id: string; title: string; agent: AgentRole; description: string }[] }>(planResult);
      if (plan?.tasks) {
        this.memory.pendingTasks = plan.tasks.map((t) => t.title);
        this.emit_event({ agent: "planner", type: "plan", content: `${plan.tasks.length} tasks planned`, metadata: { tasks: plan.tasks } });
      }

      // ── PHASE 3: CREATE FOLDER STRUCTURE ──────────────────────────
      if (this.memory.folderStructure.length > 0) {
        const mkdirCmd = `mkdir -p ${this.memory.folderStructure.join(" ")}`;
        const mkResult = await this.sandbox.exec(mkdirCmd);
        this.emit_event({ agent: "architect", type: "terminal", content: mkResult.output });
      }

      // ── PHASE 4: BACKEND DEVELOPMENT ──────────────────────────────
      const backendResult = await this.callAgent(
        "backend",
        `Implement the complete backend for: "${this.idea}"\nStack: ${JSON.stringify(this.memory.stack)}\nFolder structure: ${this.memory.folderStructure.join(", ")}\nGenerate ALL backend files needed.`
      );
      await this.processFiles(backendResult, "backend");

      // ── PHASE 5: FRONTEND DEVELOPMENT ────────────────────────────
      const frontendResult = await this.callAgent(
        "frontend",
        `Implement the complete frontend for: "${this.idea}"\nStack: ${JSON.stringify(this.memory.stack)}\nBackend API is running. Create all UI components, pages, and API integration.`
      );
      await this.processFiles(frontendResult, "frontend");

      // ── PHASE 6: REVIEW ──────────────────────────────────────────
      const reviewResult = await this.callAgent(
        "reviewer",
        `Review all generated files:\n${this.memory.filesCreated.join("\n")}`
      );
      const review = this.parseJSON<{ issues: unknown[]; approved: boolean }>(reviewResult);
      if (review && !review.approved && review.issues?.length) {
        this.emit_event({ agent: "reviewer", type: "thinking", content: `Found ${review.issues.length} issues, sending to debugger` });
        const debugResult = await this.callAgent(
          "debugger",
          `Fix these issues: ${JSON.stringify(review.issues)}`
        );
        await this.processFiles(debugResult, "debugger");
      }

      // ── PHASE 7: INSTALL DEPENDENCIES + BUILD ────────────────────
      await this.installDependencies();

      // ── PHASE 8: GENERATE SETUP DOCS ─────────────────────────────
      await this.generateSetupDocs();

      await query(
        `UPDATE sessions SET status = 'completed', finished_at = NOW() WHERE id = $1`,
        [this.sessionId]
      );
      await query(
        `UPDATE projects SET status = 'completed', updated_at = NOW() WHERE id = $1`,
        [this.projectId]
      );

      this.emit_event({ agent: "planner", type: "done", content: "Project build complete. All files generated." });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emit_event({ agent: "debugger", type: "error", content: msg });
      await query(`UPDATE sessions SET status = 'failed', finished_at = NOW(), error = $1 WHERE id = $2`, [msg, this.sessionId]);
      await query(`UPDATE projects SET status = 'failed' WHERE id = $1`, [this.projectId]);
    }
  }

  private async processFiles(agentOutput: string, agent: AgentRole) {
    const parsed = this.parseJSON<{ files?: { path: string; content: string; language?: string }[]; commands?: string[] }>(agentOutput);
    if (!parsed) return;

    if (parsed.files) {
      for (const file of parsed.files) {
        await this.fileService.writeFile(file.path, file.content, file.language);
        await this.sandbox.writeFile(file.path, file.content);
        this.memory.filesCreated.push(file.path);
        this.emit_event({ agent, type: "file_created", content: file.path, metadata: { language: file.language } });
      }
    }

    if (parsed.commands) {
      for (const cmd of parsed.commands) {
        this.emit_event({ agent, type: "terminal", content: `$ ${cmd}` });
        const result = await this.sandbox.exec(cmd);
        this.emit_event({ agent, type: "terminal", content: result.output });
        if (result.exitCode !== 0 && result.exitCode !== null) {
          this.memory.errors.push(`Command failed: ${cmd}\n${result.output}`);
        }
      }
    }
  }

  private async installDependencies() {
    const stack = this.memory.stack;
    const commands: string[] = [];

    if (stack.backend?.includes("node") || stack.backend?.includes("express")) {
      commands.push("cd backend && npm install 2>&1 | tail -5");
    }
    if (stack.backend?.includes("python") || stack.backend?.includes("fastapi")) {
      commands.push("cd backend && pip install -r requirements.txt 2>&1 | tail -10");
    }
    if (stack.frontend?.includes("next") || stack.frontend?.includes("react")) {
      commands.push("cd frontend && npm install 2>&1 | tail -5");
    }

    for (const cmd of commands) {
      this.emit_event({ agent: "planner", type: "terminal", content: `$ ${cmd}` });
      const result = await this.sandbox.exec(cmd);
      this.emit_event({ agent: "planner", type: "terminal", content: result.output });
    }
  }

  private async generateSetupDocs() {
    const readme = `# ${this.idea}

## Stack
${Object.entries(this.memory.stack).map(([k, v]) => `- **${k}**: ${v}`).join("\n")}

## Files Generated
${this.memory.filesCreated.map((f) => `- \`${f}\``).join("\n")}

## Quick Start

\`\`\`bash
# 1. Clone and enter
cd project

# 2. Set up environment
cp .env.example .env
# Edit .env and add your API keys

# 3. Run with Docker
docker-compose up --build

# OR run locally
npm install
npm run dev
\`\`\`

## Build Target
${this.buildTarget}

---
*Generated by Agentic Builder*
`;
    await this.fileService.writeFile("README.md", readme, "markdown");
    await this.sandbox.writeFile("README.md", readme);
    this.memory.filesCreated.push("README.md");
    this.emit_event({ agent: "planner", type: "file_created", content: "README.md" });
  }
}
