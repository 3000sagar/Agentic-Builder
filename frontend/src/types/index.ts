export interface Project {
  id: string;
  user_id: string;
  name: string;
  description: string;
  build_target: "webapp" | "mobile" | "extension" | "cli";
  status: "idle" | "building" | "completed" | "failed";
  workspace_path: string | null;
  stack: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export interface AgentEvent {
  id?: string;
  agent: "architect" | "planner" | "backend" | "frontend" | "reviewer" | "debugger";
  type: "thinking" | "plan" | "code" | "file_created" | "terminal" | "error" | "done" | "agent_switch";
  content: string;
  metadata?: Record<string, unknown>;
  sessionId?: string;
  created_at?: string;
}

export interface ProjectFile {
  path: string;
  language: string;
  updated_at?: string;
}

export interface FileContent {
  path: string;
  content: string;
  language: string;
}
