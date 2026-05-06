import { Server as HttpServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import jwt from "jsonwebtoken";
import { AgentOrchestrator } from "../agents/orchestrator";
import { query, queryOne } from "../db/client";

interface Client {
  ws: WebSocket;
  userId: string;
  projectId?: string;
}

const clients = new Map<string, Client>();

export function setupWebSocket(server: HttpServer) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws, req) => {
    const url = new URL(req.url || "", `http://localhost`);
    const token = url.searchParams.get("token");
    const clientId = url.searchParams.get("clientId") || crypto.randomUUID();

    if (!token) {
      ws.close(4001, "Missing token");
      return;
    }

    let userId: string;
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string };
      userId = payload.userId;
    } catch {
      ws.close(4001, "Invalid token");
      return;
    }

    clients.set(clientId, { ws, userId });

    ws.on("message", async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type: string; payload: Record<string, unknown> };
        await handleMessage(clientId, userId, msg.type, msg.payload);
      } catch (err) {
        sendToClient(clientId, { type: "error", payload: { message: "Invalid message format" } });
      }
    });

    ws.on("close", () => {
      clients.delete(clientId);
    });

    ws.on("error", () => {
      clients.delete(clientId);
    });

    sendToClient(clientId, { type: "connected", payload: { clientId } });
  });
}

async function handleMessage(clientId: string, userId: string, type: string, payload: Record<string, unknown>) {
  switch (type) {
    case "start_build": {
      const { projectId } = payload as { projectId: string };
      const project = await queryOne<{ id: string; name: string; description: string; build_target: string; user_id: string }>(
        "SELECT * FROM projects WHERE id = $1",
        [projectId]
      );
      if (!project || project.user_id !== userId) {
        sendToClient(clientId, { type: "error", payload: { message: "Project not found" } });
        return;
      }

      const [session] = await query<{ id: string }>(
        "INSERT INTO sessions (project_id) VALUES ($1) RETURNING id",
        [projectId]
      );

      await query("UPDATE projects SET status = 'building' WHERE id = $1", [projectId]);

      const orchestrator = new AgentOrchestrator(
        projectId,
        project.description || project.name,
        project.build_target,
        session.id
      );

      orchestrator.on("event", (event) => {
        sendToClient(clientId, { type: "agent_event", payload: { ...event, sessionId: session.id } });
      });

      orchestrator.run().catch((err) => {
        sendToClient(clientId, { type: "error", payload: { message: err.message } });
      });

      sendToClient(clientId, { type: "build_started", payload: { sessionId: session.id } });
      break;
    }

    case "subscribe_project": {
      const client = clients.get(clientId);
      if (client) {
        client.projectId = payload.projectId as string;
        clients.set(clientId, client);
      }
      break;
    }

    default:
      sendToClient(clientId, { type: "error", payload: { message: `Unknown message type: ${type}` } });
  }
}

export function sendToClient(clientId: string, message: unknown) {
  const client = clients.get(clientId);
  if (client?.ws.readyState === WebSocket.OPEN) {
    client.ws.send(JSON.stringify(message));
  }
}

export function broadcastToProject(projectId: string, message: unknown) {
  for (const client of clients.values()) {
    if (client.projectId === projectId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify(message));
    }
  }
}
