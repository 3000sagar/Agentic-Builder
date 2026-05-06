import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/errorHandler";
import { queryOne, query } from "../db/client";
import { FileService } from "../services/files";
import { SandboxService } from "../services/sandbox";
import fs from "fs";
import path from "path";

export const filesRouter = Router();
filesRouter.use(requireAuth);

filesRouter.get("/:projectId", async (req: AuthRequest, res: Response) => {
  const project = await queryOne("SELECT id FROM projects WHERE id=$1 AND user_id=$2", [req.params.projectId, req.userId]);
  if (!project) { res.status(404).json({ error: "Not found" }); return; }
  const fileService = new FileService(req.params.projectId);
  const files = await fileService.listFiles();
  res.json(files);
});

filesRouter.get("/:projectId/content", async (req: AuthRequest, res: Response) => {
  const project = await queryOne("SELECT id FROM projects WHERE id=$1 AND user_id=$2", [req.params.projectId, req.userId]);
  if (!project) { res.status(404).json({ error: "Not found" }); return; }
  const filePath = req.query.path as string;
  if (!filePath) { res.status(400).json({ error: "Missing path" }); return; }
  const fileService = new FileService(req.params.projectId);
  const file = await fileService.getFile(filePath);
  if (!file) { res.status(404).json({ error: "File not found" }); return; }
  res.json(file);
});

filesRouter.put("/:projectId/content", async (req: AuthRequest, res: Response) => {
  const project = await queryOne("SELECT id FROM projects WHERE id=$1 AND user_id=$2", [req.params.projectId, req.userId]);
  if (!project) { res.status(404).json({ error: "Not found" }); return; }
  const { path: filePath, content } = req.body as { path: string; content: string };
  if (!filePath || content === undefined) { res.status(400).json({ error: "Missing path or content" }); return; }
  const fileService = new FileService(req.params.projectId);
  await fileService.writeFile(filePath, content);
  const sandbox = new SandboxService(req.params.projectId);
  await sandbox.writeFile(filePath, content);
  res.json({ ok: true });
});

filesRouter.get("/:projectId/download", async (req: AuthRequest, res: Response) => {
  const project = await queryOne("SELECT id FROM projects WHERE id=$1 AND user_id=$2", [req.params.projectId, req.userId]);
  if (!project) { res.status(404).json({ error: "Not found" }); return; }
  const sandbox = new SandboxService(req.params.projectId);
  try {
    const zipPath = await sandbox.createZip();
    res.download(zipPath, "project.zip", () => {
      fs.unlink(zipPath, () => {});
    });
  } catch {
    res.status(500).json({ error: "Failed to create ZIP" });
  }
});
