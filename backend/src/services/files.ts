import { query } from "../db/client";
import path from "path";

const LANG_MAP: Record<string, string> = {
  ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript",
  py: "python", go: "go", rs: "rust", java: "java", cs: "csharp",
  html: "html", css: "css", scss: "scss", json: "json", md: "markdown",
  yaml: "yaml", yml: "yaml", sh: "shell", bash: "shell", env: "dotenv",
  sql: "sql", dockerfile: "dockerfile", toml: "toml",
};

function detectLanguage(filePath: string, provided?: string): string {
  if (provided) return provided;
  const ext = path.extname(filePath).replace(".", "").toLowerCase();
  const base = path.basename(filePath).toLowerCase();
  if (base === "dockerfile") return "dockerfile";
  if (base === ".env" || base === ".env.example") return "dotenv";
  return LANG_MAP[ext] || "plaintext";
}

export class FileService {
  constructor(private projectId: string) {}

  async writeFile(filePath: string, content: string, language?: string) {
    const lang = detectLanguage(filePath, language);
    await query(
      `INSERT INTO project_files (project_id, path, content, language, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (project_id, path) DO UPDATE
       SET content = EXCLUDED.content, language = EXCLUDED.language, updated_at = NOW()`,
      [this.projectId, filePath, content, lang]
    );
  }

  async getFile(filePath: string) {
    const rows = await query<{ path: string; content: string; language: string }>(
      `SELECT path, content, language FROM project_files WHERE project_id = $1 AND path = $2`,
      [this.projectId, filePath]
    );
    return rows[0] ?? null;
  }

  async listFiles() {
    return query<{ path: string; language: string; updated_at: string }>(
      `SELECT path, language, updated_at FROM project_files WHERE project_id = $1 ORDER BY path`,
      [this.projectId]
    );
  }

  async getAllFiles() {
    return query<{ path: string; content: string; language: string }>(
      `SELECT path, content, language FROM project_files WHERE project_id = $1 ORDER BY path`,
      [this.projectId]
    );
  }

  async updateStack(stack: Record<string, string>) {
    await query(
      `UPDATE projects SET stack = $1, updated_at = NOW() WHERE id = $2`,
      [JSON.stringify(stack), this.projectId]
    );
  }
}
