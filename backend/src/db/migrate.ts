import { db } from "./client";

const MIGRATIONS = [
  `
  CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    build_target TEXT NOT NULL DEFAULT 'webapp',
    status TEXT NOT NULL DEFAULT 'idle',
    workspace_path TEXT,
    stack JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'running',
    started_at TIMESTAMPTZ DEFAULT NOW(),
    finished_at TIMESTAMPTZ,
    error TEXT
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS agent_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
    agent TEXT NOT NULL,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
  );
  `,
  `
  CREATE TABLE IF NOT EXISTS project_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    path TEXT NOT NULL,
    content TEXT,
    language TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(project_id, path)
  );
  `,
  `
  CREATE INDEX IF NOT EXISTS idx_agent_events_session ON agent_events(session_id);
  CREATE INDEX IF NOT EXISTS idx_project_files_project ON project_files(project_id);
  CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id);
  `,
];

export async function runMigrations() {
  const client = await db.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS migrations (
        id SERIAL PRIMARY KEY,
        applied_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    const { rows } = await client.query("SELECT COUNT(*) as count FROM migrations");
    const applied = parseInt(rows[0].count, 10);

    for (let i = applied; i < MIGRATIONS.length; i++) {
      await client.query("BEGIN");
      try {
        await client.query(MIGRATIONS[i]);
        await client.query("INSERT INTO migrations DEFAULT VALUES");
        await client.query("COMMIT");
        console.log(`[migrations] Applied migration ${i + 1}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    console.log("[migrations] All migrations applied");
  } finally {
    client.release();
  }
}
