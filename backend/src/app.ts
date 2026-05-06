import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { authRouter } from "./routes/auth";
import { projectRouter } from "./routes/projects";
import { agentRouter } from "./routes/agent";
import { filesRouter } from "./routes/files";
import { errorHandler } from "./middleware/errorHandler";

export const app = express();

app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || "*",
  credentials: true,
}));
app.use(express.json({ limit: "10mb" }));

app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }), authRouter);
app.use("/api/projects", projectRouter);
app.use("/api/agent", agentRouter);
app.use("/api/files", filesRouter);

app.get("/health", (_req, res) => res.json({ status: "ok", ts: Date.now() }));

app.use(errorHandler);
