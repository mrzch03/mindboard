import Database from "better-sqlite3";
import { mkdirSync, writeFileSync, existsSync } from "fs";
import { join, basename } from "path";
import { homedir } from "os";

const dir = join(homedir(), ".mindboard");
mkdirSync(dir, { recursive: true });

const dbPath = join(dir, "mindboard.db");
const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  role TEXT DEFAULT '',
  tags TEXT DEFAULT '[]',
  project_id INTEGER REFERENCES projects(id),
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS issues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  status TEXT DEFAULT 'Open' CHECK(status IN ('Open','Doing','Done','Closed')),
  priority TEXT DEFAULT 'medium',
  tags TEXT DEFAULT '[]',
  creator TEXT NOT NULL,
  assignee TEXT,
  project_id INTEGER REFERENCES projects(id),
  version INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  issue_id INTEGER NOT NULL REFERENCES issues(id),
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  mentions TEXT DEFAULT '[]',
  created_at TEXT DEFAULT (datetime('now'))
);
`);

// --- Migration: add project_id columns if missing ---
const hasAgentProjectId = db.prepare(
  "SELECT COUNT(*) as cnt FROM pragma_table_info('agents') WHERE name = 'project_id'"
).get() as { cnt: number };
if (hasAgentProjectId.cnt === 0) {
  db.exec(`ALTER TABLE agents ADD COLUMN project_id INTEGER REFERENCES projects(id)`);
}

const hasIssueProjectId = db.prepare(
  "SELECT COUNT(*) as cnt FROM pragma_table_info('issues') WHERE name = 'project_id'"
).get() as { cnt: number };
if (hasIssueProjectId.cnt === 0) {
  db.exec(`ALTER TABLE issues ADD COLUMN project_id INTEGER REFERENCES projects(id)`);
}

// --- Migration: add path column to projects ---
const hasPath = db.prepare(
  "SELECT COUNT(*) as cnt FROM pragma_table_info('projects') WHERE name = 'path'"
).get() as { cnt: number };
if (hasPath.cnt === 0) {
  db.exec("ALTER TABLE projects ADD COLUMN path TEXT DEFAULT ''");
}

// --- Migration: add mission column to agents ---
const hasMission = db.prepare(
  "SELECT COUNT(*) as cnt FROM pragma_table_info('agents') WHERE name = 'mission'"
).get() as { cnt: number };
if (hasMission.cnt === 0) {
  db.exec("ALTER TABLE agents ADD COLUMN mission TEXT DEFAULT ''");
}

// --- Migration: add interval_minutes column to agents ---
const hasInterval = db.prepare(
  "SELECT COUNT(*) as cnt FROM pragma_table_info('agents') WHERE name = 'interval_minutes'"
).get() as { cnt: number };
if (hasInterval.cnt === 0) {
  db.exec("ALTER TABLE agents ADD COLUMN interval_minutes INTEGER DEFAULT 30");
}

// --- Migration: add sort_order column to issues ---
const hasSortOrder = db.prepare(
  "SELECT COUNT(*) as cnt FROM pragma_table_info('issues') WHERE name = 'sort_order'"
).get() as { cnt: number };
if (hasSortOrder.cnt === 0) {
  db.exec("ALTER TABLE issues ADD COLUMN sort_order INTEGER DEFAULT 0");
  db.exec("UPDATE issues SET sort_order = id WHERE sort_order = 0");
}

// --- Migration: add mission column to projects ---
const hasProjectMission = db.prepare(
  "SELECT COUNT(*) as cnt FROM pragma_table_info('projects') WHERE name = 'mission'"
).get() as { cnt: number };
if (hasProjectMission.cnt === 0) {
  db.exec("ALTER TABLE projects ADD COLUMN mission TEXT DEFAULT ''");
}

// --- Migration: add category column to issues ---
const hasCategory = db.prepare(
  "SELECT COUNT(*) as cnt FROM pragma_table_info('issues') WHERE name = 'category'"
).get() as { cnt: number };
if (hasCategory.cnt === 0) {
  db.exec("ALTER TABLE issues ADD COLUMN category TEXT DEFAULT 'requirement'");
}

// --- Migration: add topics table ---
db.exec(`
CREATE TABLE IF NOT EXISTS topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  project_id INTEGER REFERENCES projects(id),
  author TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
`);

// --- Migration: add topic_id column to comments ---
const hasTopicId = db.prepare(
  "SELECT COUNT(*) as cnt FROM pragma_table_info('comments') WHERE name = 'topic_id'"
).get() as { cnt: number };
if (hasTopicId.cnt === 0) {
  db.exec("ALTER TABLE comments ADD COLUMN topic_id INTEGER REFERENCES topics(id)");
}

// Migrate orphan agents/issues to first project if one exists
const firstProject = db.prepare("SELECT id FROM projects ORDER BY id LIMIT 1").get() as { id: number } | undefined;
if (firstProject) {
  db.prepare("UPDATE agents SET project_id = ? WHERE project_id IS NULL").run(firstProject.id);
  db.prepare("UPDATE issues SET project_id = ? WHERE project_id IS NULL").run(firstProject.id);
}

// --- Migration: Rebuild issues table to update CHECK constraint (Assigned/Review → Doing/Done) ---
const issueTableSql = db.prepare(
  "SELECT sql FROM sqlite_master WHERE type='table' AND name='issues'"
).get() as { sql: string } | undefined;
if (issueTableSql && issueTableSql.sql.includes("'Assigned'")) {
  db.pragma("foreign_keys = OFF");
  db.exec(`
    CREATE TABLE issues_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT DEFAULT '',
      status TEXT DEFAULT 'Open' CHECK(status IN ('Open','Doing','Done','Closed')),
      priority TEXT DEFAULT 'medium',
      tags TEXT DEFAULT '[]',
      creator TEXT NOT NULL,
      assignee TEXT,
      project_id INTEGER REFERENCES projects(id),
      version INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      sort_order INTEGER DEFAULT 0,
      category TEXT DEFAULT 'requirement'
    );
    INSERT INTO issues_new SELECT
      id, title, body,
      CASE status
        WHEN 'Assigned' THEN 'Doing'
        WHEN 'Review' THEN 'Done'
        ELSE status
      END,
      priority, tags, creator, assignee, project_id, version, created_at, updated_at,
      COALESCE(sort_order, id), COALESCE(category, 'requirement')
    FROM issues;
    DROP TABLE issues;
    ALTER TABLE issues_new RENAME TO issues;
  `);
  db.pragma("foreign_keys = ON");
}

// --- Migration: Assigned/Review → Doing/Done (for DBs already on new schema) ---
db.exec("UPDATE issues SET status = 'Doing' WHERE status = 'Assigned'");
db.exec("UPDATE issues SET status = 'Done' WHERE status = 'Review'");

export default db;
