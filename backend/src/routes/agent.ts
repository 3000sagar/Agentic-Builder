import { Router, Response } from "express";
import { z } from "zod";
import { requireAuth, AuthRequest } from "../middleware/errorHandler";
import { queryOne, query } from "../db/client";
import { FileService } from "../services/files";
import { AgentOrchestrator } from "../agents/orchestrator";

export const agentRouter = Router();
agentRouter.use(requireAuth);

const chatSchema = z.object({
  projectId: z.string().uuid(),
  message: z.string().min(1).max(4000),
  agent: z.enum(["architect", "planner", "backend", "frontend", "reviewer", "debugger"]).optional(),
});

agentRouter.post("/chat", async (req: AuthRequest, res: Response) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const { projectId, message, agent } = parsed.data;

  const project = await queryOne<{ id: string; description: string; stack: unknown; user_id: string }>(
    "SELECT * FROM projects WHERE id = $1 AND user_id = $2",
    [projectId, req.userId]
  );
  if (!project) { res.status(404).json({ error: "Project not found" }); return; }

  const fileService = new FileService(projectId);
  const files = await fileService.listFiles();

  const systemPrompt = `You are an expert full-stack developer assisting with a project.
Project: ${project.description}
Stack: ${JSON.stringify(project.stack)}
Files in project: ${files.map((f) => f.path).join(", ")}
${agent ? `You are acting as the ${agent.toUpperCase()} agent.` : ""}
Provide helpful, specific guidance. If generating code, output complete files.`;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  // Use Gemini 1.5 Pro for chat — 1M context fits the entire project
  const orchestrator = new AgentOrchestrator(projectId, project.description || "", "webapp", "chat");
  const stream = await orchestrator.callGeminiChat(systemPrompt, message);

  for await (const text of stream) {
    res.write(`data: ${JSON.stringify({ text })}\n\n`);
  }

  res.write("data: [DONE]\n\n");
  res.end();
});

agentRouter.post("/run-command", async (req: AuthRequest, res: Response) => {
  const { projectId, command } = req.body as { projectId: string; command: string };
  const project = await queryOne("SELECT id FROM projects WHERE id=$1 AND user_id=$2", [projectId, req.userId]);
  if (!project) { res.status(404).json({ error: "Not found" }); return; }

  const DANGEROUS = ["rm -rf /", ":(){ :|:& };:", "dd if=", "mkfs", "wget", "curl", "nc ", "ncat"];
  if (DANGEROUS.some((d) => command.includes(d))) {
    res.status(400).json({ error: "Dangerous command blocked" });
    return;
  }

  const { SandboxService } = await import("../services/sandbox");
  const sandbox = new SandboxService(projectId);
  const result = await sandbox.exec(command);
  res.json(result);
});
