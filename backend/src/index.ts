import "dotenv/config";
import http from "http";
import { app } from "./app";
import { setupWebSocket } from "./services/websocket";
import { db } from "./db/client";
import { runMigrations } from "./db/migrate";

const PORT = parseInt(process.env.PORT || "4000", 10);

async function main() {
  await runMigrations();
  await db.connect();

  const server = http.createServer(app);
  setupWebSocket(server);

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[server] Running on port ${PORT}`);
  });

  process.on("SIGTERM", async () => {
    console.log("[server] SIGTERM received, shutting down");
    await db.end();
    server.close(() => process.exit(0));
  });
}

main().catch((err) => {
  console.error("[server] Fatal startup error:", err);
  process.exit(1);
});
