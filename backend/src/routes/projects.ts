import { Router, Response } from "express";
import { z } from "zod";
import { query, queryOne } from "../db/client";
import { requireAuth, AuthRequest } from "../middleware/errorHandler";

export const projectRouter = Router();
projectRouter.use(requireAuth);

const createSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().min(5).max(2000),
  buildTarget: z.enum(["webapp", "mobile", "extension", "cli"]),
});

projectRouter.get("/", async (req: AuthRequest, res: Response) => {
  const projects = await query(
    `SELECT id, name, description, build_target, status, stack, created_at, updated_at
     FROM projects WHERE user_id = $1 ORDER BY updated_at DESC`,
    [req.userId]
  );
  res.json(projects);
});

projectRouter.post("/", async (req: AuthRequest, res: Response) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const { name, description, buildTarget } = parsed.data;
  const [project] = await query<{ id: string }>(
    `INSERT INTO projects (user_id, name, description, build_target) VALUES ($1,$2,$3,$4) RETURNING id`,
    [req.userId, name, description, buildTarget]
  );
  res.status(201).json(project);
});

projectRouter.get("/:id", async (req: AuthRequest, res: Response) => {
  const project = await queryOne(
    `SELECT * FROM projects WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.userId]
  );
  if (!project) { res.status(404).json({ error: "Not found" }); return; }
  res.json(project);
});

projectRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  await query("DELETE FROM projects WHERE id = $1 AND user_id = $2", [req.params.id, req.userId]);
  res.json({ ok: true });
});

projectRouter.get("/:id/sessions", async (req: AuthRequest, res: Response) => {
  const project = await queryOne("SELECT id FROM projects WHERE id=$1 AND user_id=$2", [req.params.id, req.userId]);
  if (!project) { res.status(404).json({ error: "Not found" }); return; }
  const sessions = await query(
    `SELECT id, status, started_at, finished_at, error FROM sessions WHERE project_id = $1 ORDER BY started_at DESC`,
    [req.params.id]
  );
  res.json(sessions);
});

projectRouter.get("/:id/events", async (req: AuthRequest, res: Response) => {
  const project = await queryOne("SELECT id FROM projects WHERE id=$1 AND user_id=$2", [req.params.id, req.userId]);
  if (!project) { res.status(404).json({ error: "Not found" }); return; }
  const sessionId = req.query.sessionId as string;
  const events = await query(
    `SELECT ae.* FROM agent_events ae
     JOIN sessions s ON s.id = ae.session_id
     WHERE s.project_id = $1 ${sessionId ? "AND ae.session_id = $2" : ""}
     ORDER BY ae.created_at ASC LIMIT 1000`,
    sessionId ? [req.params.id, sessionId] : [req.params.id]
  );
  res.json(events);
});
