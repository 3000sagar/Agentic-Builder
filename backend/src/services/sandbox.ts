import Docker from "dockerode";
import fs from "fs/promises";
import path from "path";

const docker = new Docker({ socketPath: process.env.DOCKER_SOCKET || "/var/run/docker.sock" });
const WORKSPACE_ROOT = process.env.SANDBOX_WORKSPACE || "/workspaces";
const SANDBOX_IMAGE = process.env.SANDBOX_IMAGE || "sandbox-runner";
const EXEC_TIMEOUT_MS = 60_000;

export interface ExecResult {
  output: string;
  exitCode: number | null;
}

export class SandboxService {
  private workspacePath: string;

  constructor(private projectId: string) {
    this.workspacePath = path.join(WORKSPACE_ROOT, projectId);
  }

  async init() {
    await fs.mkdir(this.workspacePath, { recursive: true });
  }

  async exec(command: string): Promise<ExecResult> {
    try {
      const container = await docker.createContainer({
        Image: SANDBOX_IMAGE,
        Cmd: ["sh", "-c", command],
        WorkingDir: "/workspace",
        HostConfig: {
          Binds: [`${this.workspacePath}:/workspace`],
          Memory: 512 * 1024 * 1024,
          CpuPeriod: 100000,
          CpuQuota: 50000,
          NetworkMode: "none",
          ReadonlyRootfs: false,
          AutoRemove: false,
        },
        NetworkDisabled: true,
      });

      await container.start();

      const timeout = new Promise<ExecResult>((resolve) =>
        setTimeout(() => resolve({ output: "Command timed out", exitCode: 124 }), EXEC_TIMEOUT_MS)
      );

      const exec = new Promise<ExecResult>(async (resolve) => {
        const logs = await container.logs({ stdout: true, stderr: true, follow: true });
        let output = "";
        logs.on("data", (chunk: Buffer) => {
          output += chunk.slice(8).toString("utf8");
        });
        logs.on("end", async () => {
          const info = await container.inspect();
          await container.remove({ force: true });
          resolve({ output: output.trim(), exitCode: info.State.ExitCode });
        });
      });

      return Promise.race([exec, timeout]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { output: `Sandbox error: ${msg}`, exitCode: 1 };
    }
  }

  async writeFile(filePath: string, content: string) {
    const fullPath = path.join(this.workspacePath, filePath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, "utf8");
  }

  async readFile(filePath: string): Promise<string> {
    const fullPath = path.join(this.workspacePath, filePath);
    return fs.readFile(fullPath, "utf8");
  }

  async listFiles(subPath = ""): Promise<string[]> {
    const basePath = path.join(this.workspacePath, subPath);
    const files: string[] = [];
    async function walk(dir: string) {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!["node_modules", ".git", ".next", "dist", "__pycache__", ".venv"].includes(entry.name)) {
            await walk(full);
          }
        } else {
          files.push(full);
        }
      }
    }
    try {
      await walk(basePath);
    } catch {
      return [];
    }
    return files.map((f) => path.relative(basePath, f));
  }

  async createZip(): Promise<string> {
    const zipPath = path.join(WORKSPACE_ROOT, `${this.projectId}.zip`);
    await this.exec(`cd /workspace && zip -r /tmp/project.zip . -x "node_modules/*" -x ".next/*" -x "dist/*" && cp /tmp/project.zip ${zipPath.replace(WORKSPACE_ROOT, "/workspaces")}`);
    return zipPath;
  }
}
