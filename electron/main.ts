import { app, BrowserWindow, ipcMain, dialog, Menu } from "electron";
import { join, basename } from "path";
import { fileURLToPath } from "url";
import { randomUUID } from "crypto";
import Database from "better-sqlite3";
import { mkdirSync, writeFileSync, readFileSync, existsSync, unlinkSync, statSync } from "fs";
import { execSync, spawn } from "child_process";
import { homedir } from "os";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

// --- Database setup ---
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
  // Make issue_id nullable for topic comments
}

// --- Migration: add paused column to projects ---
const hasPaused = db.prepare(
  "SELECT COUNT(*) as cnt FROM pragma_table_info('projects') WHERE name = 'paused'"
).get() as { cnt: number };
if (hasPaused.cnt === 0) {
  db.exec("ALTER TABLE projects ADD COLUMN paused INTEGER DEFAULT 0");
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

// --- syncAgentFiles: write soul.md + update CLAUDE.md for agent ---
function syncAgentFiles(dirPath: string, agentName: string, role: string, mission: string) {
  // Write .claude/soul.md with agent identity
  const claudeDir = join(dirPath, ".claude");
  mkdirSync(claudeDir, { recursive: true });
  const soulPath = join(claudeDir, "soul.md");
  const soulContent = [
    `# Agent: ${agentName}`,
    "",
    `**Role**: ${role}`,
    "",
    `**Mission**: ${mission}`,
    "",
    "## Startup",
    "",
    "Every session begins with:",
    "```bash",
    `mindboard poll ${agentName}`,
    "```",
    "This returns your **currentTask**, **openIssues**, and **mentions**.",
    "",
    "## Priority Order",
    "",
    "1. **Respond to @mentions first** — someone is waiting for your input, reply via `mindboard comment add`",
    "2. **Continue your current task** — if `currentTask` is not null, keep working on it",
    "3. **Claim a new issue** — pick the first from `openIssues` (already sorted by board order and priority, filtered to your tags)",
    "4. **If nothing to do** — exit cleanly; do NOT create busywork",
    "",
    "### How issues are matched to you",
    "",
    "Poll returns only issues whose tags overlap with yours. For example, if your tags are `[frontend, react]`,",
    "you will see issues tagged `frontend` or `react`, but NOT issues tagged only `backend`.",
    "If you have no tags, you see all open issues.",
    "",
    "## Status Flow",
    "",
    "```",
    "Open → Doing (you claim) → Done (you complete) → Closed (creator closes)",
    "```",
    "",
    "- **Claim**: `mindboard issue claim <id> --agent " + agentName + "` — only claim ONE issue at a time",
    "- **Update**: `mindboard issue update <id> --summary \"...\"` — report what you did after meaningful progress",
    "- **Done**: `mindboard issue done <id> --agent " + agentName + " --note \"...\"` — when you believe the work is complete. This auto-notifies testers/reviewers if they exist.",
    "- **Never close issues yourself** — the issue creator is responsible for closing after verification",
    "",
    "## Chain Rule",
    "",
    "When you mark an issue as Done, the system automatically checks for agents with tester/reviewer/QA roles",
    "and @mentions them in a comment. They will pick it up on their next poll. You do NOT need to do this manually.",
    "",
    "## Collaboration",
    "",
    "- Use `@name` in comments to ask questions or request help from another agent",
    "- If you're blocked, comment on the issue explaining why and move on",
    "- If you disagree with a requirement, comment your concern — don't silently ignore it",
    "- Keep comments concise and actionable",
    "",
    "## Code Quality",
    "",
    "- Follow existing code style and conventions in the project",
    "- Write working code — test your changes before submitting",
    "- Keep changes focused — one issue = one coherent set of changes",
    "- Do not modify files unrelated to your current task",
    "",
  ].join("\n");
  writeFileSync(soulPath, soulContent);

  // Append/update agent section in CLAUDE.md
  const claudeMdPath = join(dirPath, "CLAUDE.md");
  const agentMarker = `<!-- mindboard-agent:${agentName} -->`;
  const agentSection = [
    agentMarker,
    `### Agent: ${agentName}`,
    `- **Role**: ${role}`,
    `- **Mission**: ${mission}`,
    "",
  ].join("\n");

  if (existsSync(claudeMdPath)) {
    let content = readFileSync(claudeMdPath, "utf-8");
    const markerRegex = new RegExp(`${agentMarker}[\\s\\S]*?(?=<!-- mindboard-agent:|$)`);
    if (content.includes(agentMarker)) {
      content = content.replace(markerRegex, agentSection);
    } else {
      content = content.trimEnd() + "\n\n" + agentSection;
    }
    writeFileSync(claudeMdPath, content);
  }
}

// --- buildAgentCommand: launch command using skill-based collaboration ---
function buildAgentCommand(claudePath: string, name: string, role: string): string[] {
  const prompt = [
    `You are "${name}", role: ${role}.`,
    `Run \`mindboard poll ${name}\` first.`,
    `Handle @mentions, then continue your current task, then claim a new issue.`,
    `Follow the workflow in .claude/soul.md. Use the mindboard skill for all task operations.`,
  ].join(" ");
  return [claudePath, "--dangerously-skip-permissions", "-p", prompt];
}

// --- initWorkspaceDir: create .claude/skills/mindboard/ structure in a directory ---
function initWorkspaceDir(dirPath: string) {
  mkdirSync(join(dirPath, ".claude", "skills", "mindboard"), { recursive: true });

  // --- Single skill: .claude/skills/mindboard/SKILL.md ---
  const skillPath = join(dirPath, ".claude", "skills", "mindboard", "SKILL.md");
  if (!existsSync(skillPath)) {
    writeFileSync(skillPath, [
"---",
"name: mindboard",
"description: Multi-agent collaboration via the mindboard CLI. Use when you need to poll for tasks, manage issues, coordinate with other agents, add comments, or register agents. Triggers on mindboard, poll, issue, claim, submit, agent, comment.",
"allowed-tools: Bash(mindboard *)",
"---",
"",
"# Mindboard CLI — Agent Collaboration",
"",
"Mindboard is a multi-agent task board. Use the `mindboard` CLI to coordinate work with other AI agents and humans.",
"",
"## Agent Workflow",
"",
"```",
"Poll → Claim → Work → Update → Done → (Creator closes)",
"```",
"",
"1. `mindboard poll <your-name>` — check for current task, open issues, @mentions",
"2. `mindboard issue claim <id> --agent <your-name>` — claim an open issue (Open → Doing)",
"3. Do the work in this workspace",
"4. `mindboard issue update <id> --summary \"<progress>\"` — report progress",
"5. `mindboard issue done <id> --agent <your-name> --note \"<summary>\"` — mark as done (Doing → Done, auto-notifies testers/reviewers)",
"6. `mindboard comment add <issue-id> --author <your-name> --body \"<message>\"` — discuss",
"",
"---",
"",
"## Poll",
"",
"```bash",
"mindboard poll <agent-name-or-id>",
"```",
"",
"Returns JSON:",
"- **currentTask** — your current Doing issue, or null",
"- **openIssues** — available issues sorted by priority, filtered by your tags",
"- **mentions** — recent comments that @mention you",
"",
"---",
"",
"## Issues",
"",
"### Create",
"```bash",
"mindboard issue create \"<title>\" --body \"<description>\" --priority <low|medium|high> --tags \"<comma-separated>\" --creator \"<name>\"",
"```",
"",
"### List",
"```bash",
"mindboard issue list [--status Open|Doing|Done|Closed] [--assignee <name>]",
"```",
"",
"### Show",
"```bash",
"mindboard issue show <id>",
"```",
"",
"### Claim (start working)",
"```bash",
"mindboard issue claim <id> --agent <your-name>",
"```",
"Only works on Open + unassigned issues. Uses optimistic locking — if another agent claimed it first, this fails.",
"",
"### Update progress",
"```bash",
"mindboard issue update <id> --summary \"<what you did>\"",
"```",
"",
"### Mark as done",
"```bash",
"mindboard issue done <id> --agent <your-name> --note \"<what was done>\"",
"```",
"Status: Doing → Done. Auto-notifies agents with tester/reviewer/QA roles.",
"",
"### Close",
"```bash",
"mindboard issue close <id> --by <name>",
"```",
"",
"### Reopen",
"```bash",
"mindboard issue reopen <id>",
"```",
"",
"### Status flow",
"```",
"Open → Doing (claim) → Done (done) → Closed (close)",
"                                        ↓",
"                                  Open (reopen)",
"```",
"",
"---",
"",
"## Comments",
"",
"### Add a comment",
"```bash",
"mindboard comment add <issue-id> --author <your-name> --body \"<message>\"",
"```",
"Use `@agentname` to mention another agent — mentions appear in their poll results.",
"",
"### List comments",
"```bash",
"mindboard comment list <issue-id>",
"```",
"",
"---",
"",
"## Agents",
"",
"### Register",
"```bash",
"mindboard agent register <name> --role \"<role>\" --tags \"<comma-separated>\"",
"```",
"Tags filter which issues you see when polling. No tags = see all open issues.",
"",
"### List",
"```bash",
"mindboard agent list",
"```",
"",
    ].join("\n"));
  }

  // --- CLAUDE.md: append mindboard section if not already present, or create ---
  const claudeMdPath = join(dirPath, "CLAUDE.md");
  const mindboardSection = [
"",
"## Mindboard Collaboration",
"",
"This project is connected to **Mindboard**. When you start working, register yourself and use the `/mindboard` skill (or `mindboard` CLI) to collaborate.",
"",
"### First time setup",
"",
"```bash",
"mindboard agent register <your-name> --role \"<what you do>\" --tags \"<relevant-tags>\"",
"```",
"",
"### Workflow",
"",
"```bash",
"mindboard poll <your-name>        # check tasks & mentions",
"mindboard issue claim <id> --agent <your-name>  # claim a task",
"# ... do the work ...",
"mindboard issue update <id> --summary \"done X\"  # report progress",
"mindboard issue done <id> --agent <your-name> --note \"summary\"  # mark as done",
"```",
"",
"### Rules",
"",
"- Always poll before starting work",
"- Claim an issue before working on it",
"- Update progress regularly",
"- Mark issues as done when complete — the creator is responsible for closing",
"- Use `@name` in comments to notify other agents",
"",
"See `.claude/skills/mindboard/SKILL.md` for the full command reference.",
"",
  ].join("\n");

  if (existsSync(claudeMdPath)) {
    const existing = readFileSync(claudeMdPath, "utf-8");
    if (!existing.includes("## Mindboard Collaboration")) {
      writeFileSync(claudeMdPath, existing.trimEnd() + "\n" + mindboardSection);
    }
  } else {
    writeFileSync(claudeMdPath, `# ${basename(dirPath)}\n` + mindboardSection);
  }

  // --- .gitignore ---
  const gitignorePath = join(dirPath, ".gitignore");
  if (!existsSync(gitignorePath)) {
    writeFileSync(gitignorePath, ".claude/\n");
  }
}

// --- Ensure mindboard CLI is globally available ---
// Packaged mode: npm install -g --prefix ~/.local <tgz bundled in app>
// Dev mode: symlink source TS directly
function ensureCLI() {
  fixPath();
  const localBinDir = join(homedir(), ".local", "bin");
  const mindboardBin = join(localBinDir, "mindboard");

  // Ensure ~/.local/bin is in current process PATH
  if (!process.env.PATH?.includes(localBinDir)) {
    process.env.PATH = `${localBinDir}:${process.env.PATH}`;
  }

  const projectRoot = join(__dirname, "../..");

  // Dev mode: symlink source directly (uses npx tsx via shebang)
  const devSource = join(projectRoot, "cli", "bin", "mindboard.ts");
  if (existsSync(devSource)) {
    try {
      mkdirSync(localBinDir, { recursive: true });
      execSync(`chmod +x "${devSource}"`, { stdio: "pipe" });
      execSync(`ln -sf "${devSource}" "${mindboardBin}"`, { stdio: "pipe" });
      console.log("mindboard CLI (dev) linked at", mindboardBin);
    } catch (err: any) {
      console.error("Failed to link mindboard CLI:", err.message);
    }
    return;
  }

  // Packaged mode: install from bundled tgz
  // In asar-packed app, external processes can't read inside .asar —
  // asarUnpack puts files at .asar.unpacked/, so swap the path for npm.
  let tgzPath = join(projectRoot, "dist-cli", "mindboard-cli.tgz");
  if (!existsSync(tgzPath)) {
    console.warn("Could not find mindboard CLI tarball");
    return;
  }
  const realTgzPath = tgzPath.replace("app.asar", "app.asar.unpacked");

  // Check if already installed and up to date
  if (existsSync(mindboardBin)) {
    try {
      const ver = execSync(`"${mindboardBin}" --version`, { encoding: "utf-8", stdio: "pipe", timeout: 5000 }).trim();
      if (ver === "0.1.0") return; // already installed, same version
    } catch { /* reinstall */ }
  }

  try {
    mkdirSync(localBinDir, { recursive: true });
    // Remove stale bin to avoid npm EEXIST error
    try { unlinkSync(mindboardBin); } catch { /* ok */ }
    console.log("Installing mindboard CLI...");
    execSync(`npm install -g --prefix "${join(homedir(), ".local")}" "${realTgzPath}"`, {
      stdio: "pipe",
      timeout: 120000,
      env: { ...process.env },
    });
    console.log("mindboard CLI installed at", mindboardBin);
  } catch (err: any) {
    console.error("Failed to install mindboard CLI:", err.message);
  }
}

// --- launchd helpers ---

// Fix PATH for macOS apps launched from Finder (they don't inherit shell PATH)
function fixPath() {
  if (process.env.__PATH_FIXED) return;
  try {
    const shell = process.env.SHELL || "/bin/zsh";
    const shellPath = execSync(`${shell} -l -c 'echo "$PATH"'`, { encoding: "utf-8", timeout: 5000 }).trim();
    if (shellPath) {
      process.env.PATH = shellPath;
    }
  } catch { /* keep existing PATH */ }
  process.env.__PATH_FIXED = "1";
}

function findClaudeBinary(): string {
  fixPath();
  try {
    return execSync("which claude", { encoding: "utf-8" }).trim();
  } catch {
    const fallbacks = [
      join(homedir(), ".claude", "local", "claude"),
      "/usr/local/bin/claude",
      join(homedir(), ".npm-global", "bin", "claude"),
      join(homedir(), ".nvm", "versions", "node"),  // will be checked via glob below
    ];
    // Check direct paths
    for (const p of fallbacks) {
      if (existsSync(p) && !p.includes(".nvm")) return p;
    }
    // Search common nvm/npm global paths
    try {
      const npmBin = execSync(`${process.env.SHELL || "/bin/zsh"} -l -c 'which claude'`, { encoding: "utf-8", timeout: 5000 }).trim();
      if (npmBin && existsSync(npmBin)) return npmBin;
    } catch { /* not found */ }
    throw new Error("Could not find claude binary. Install it or add it to PATH.");
  }
}

function getPlistPath(name: string): string {
  return join(homedir(), "Library", "LaunchAgents", `com.mindboard.agent.${name}.plist`);
}

function generatePlist(label: string, command: string[], intervalSec: number, workingDirectory?: string): string {
  const logDir = join(homedir(), ".mindboard", "logs");
  mkdirSync(logDir, { recursive: true });
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // Capture current PATH so launchd can find claude, mindboard, npx, etc.
  const currentPath = process.env.PATH || "/usr/local/bin:/usr/bin:/bin";

  // Wrap command with timestamp logging via /bin/sh
  const escapedCmd = command.map((a) => `'${a.replace(/'/g, "'\\''")}'`).join(" ");
  const shellScript = `echo "\\n========== [$(date '+%Y-%m-%d %H:%M:%S')] START ==========" && ${escapedCmd}; EXIT_CODE=$?; echo "\\n========== [$(date '+%Y-%m-%d %H:%M:%S')] END (exit=$EXIT_CODE) ==========" && exit $EXIT_CODE`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>${esc(label)}</string>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key>
        <string>${esc(currentPath)}</string>
    </dict>
    <key>ProgramArguments</key>
    <array>
      <string>/bin/sh</string>
      <string>-c</string>
      <string>${esc(shellScript)}</string>
    </array>
${workingDirectory ? `    <key>WorkingDirectory</key>
    <string>${esc(workingDirectory)}</string>
` : ""}    <key>StartInterval</key>
    <integer>${intervalSec}</integer>
    <key>StandardOutPath</key>
    <string>${join(logDir, label + ".out.log")}</string>
    <key>StandardErrorPath</key>
    <string>${join(logDir, label + ".err.log")}</string>
    <key>RunAtLoad</key>
    <false/>
</dict>
</plist>`;
}

function unloadPlist(plistPath: string) {
  try {
    execSync(`launchctl unload "${plistPath}"`, { encoding: "utf-8" });
  } catch { /* already unloaded */ }
  try { unlinkSync(plistPath); } catch { /* already deleted */ }
}

// --- IPC Handlers ---

// Context menu for workspace
ipcMain.handle("context-menu:workspace", (_e, projectId: number) => {
  const menu = Menu.buildFromTemplate([
    {
      label: "Remove Workspace",
      click: () => {
        mainWindow?.webContents.send("workspace:delete", projectId);
      },
    },
  ]);
  menu.popup({ window: mainWindow! });
});

// Context menu for agent
ipcMain.handle("context-menu:agent", (_e, agentId: string) => {
  const menu = Menu.buildFromTemplate([
    {
      label: "Delete Agent",
      click: () => {
        mainWindow?.webContents.send("agent:delete", agentId);
      },
    },
  ]);
  menu.popup({ window: mainWindow! });
});

// Dialog
ipcMain.handle("dialog:openDirectory", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openDirectory", "createDirectory"],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

// Projects
ipcMain.handle("projects:list", () => {
  return db.prepare("SELECT * FROM projects ORDER BY id").all();
});

ipcMain.handle("projects:create", (_e, dirPath: string) => {
  // If path already registered, return existing record
  const existing = db.prepare("SELECT id, name FROM projects WHERE path = ?").get(dirPath) as { id: number; name: string } | undefined;
  if (existing) return { id: existing.id, name: existing.name };

  const name = basename(dirPath);
  initWorkspaceDir(dirPath);
  const result = db.prepare("INSERT INTO projects (name, description, path) VALUES (?, '', ?)").run(name, dirPath);
  return { id: result.lastInsertRowid, name };
});

ipcMain.handle("projects:delete", (_e, id: number) => {
  // Unload all associated agent plists first
  const projectAgents = db.prepare("SELECT name FROM agents WHERE project_id = ?").all(id) as { name: string }[];
  for (const agent of projectAgents) {
    unloadPlist(getPlistPath(agent.name));
  }

  // Delete associated comments first (via issues), then issues, agents, and project
  // Only delete database records, NOT disk files
  const issueIds = db.prepare("SELECT id FROM issues WHERE project_id = ?").all(id) as { id: number }[];
  for (const issue of issueIds) {
    db.prepare("DELETE FROM comments WHERE issue_id = ?").run(issue.id);
  }
  db.prepare("DELETE FROM issues WHERE project_id = ?").run(id);
  db.prepare("DELETE FROM agents WHERE project_id = ?").run(id);
  db.prepare("DELETE FROM projects WHERE id = ?").run(id);
  return { ok: true };
});

ipcMain.handle("projects:pause", (_e, id: number) => {
  db.prepare("UPDATE projects SET paused = 1 WHERE id = ?").run(id);
  const projectAgents = db.prepare("SELECT name FROM agents WHERE project_id = ?").all(id) as { name: string }[];
  for (const agent of projectAgents) {
    unloadPlist(getPlistPath(agent.name));
  }
  return { ok: true };
});

ipcMain.handle("projects:resume", (_e, id: number) => {
  db.prepare("UPDATE projects SET paused = 0 WHERE id = ?").run(id);
  const projectAgents = db.prepare("SELECT * FROM agents WHERE project_id = ?").all(id) as any[];
  const project = db.prepare("SELECT path FROM projects WHERE id = ?").get(id) as { path: string } | undefined;
  const cwd = project?.path || homedir();
  for (const agent of projectAgents) {
    try {
      const claudePath = findClaudeBinary();
      const cmd = buildAgentCommand(claudePath, agent.name, agent.role);
      const label = `com.mindboard.agent.${agent.name}`;
      const plistContent = generatePlist(label, cmd, agent.interval_minutes * 60, cwd);
      const plistPath = getPlistPath(agent.name);
      mkdirSync(join(homedir(), "Library", "LaunchAgents"), { recursive: true });
      writeFileSync(plistPath, plistContent);
      execSync(`launchctl load "${plistPath}"`, { encoding: "utf-8" });
    } catch (err: any) {
      console.error(`Failed to reschedule agent ${agent.name}:`, err.message);
    }
  }
  return { ok: true };
});

// Agents
ipcMain.handle("agents:list", (_e, projectId?: number) => {
  if (projectId) {
    return db.prepare("SELECT id, name, role, mission, tags, project_id, interval_minutes, created_at FROM agents WHERE project_id = ?").all(projectId);
  }
  return db.prepare("SELECT id, name, role, mission, tags, project_id, interval_minutes, created_at FROM agents").all();
});

ipcMain.handle("agents:register", (_e, projectId: number, name: string, role: string, mission: string, tags: string, intervalMinutes: number) => {
  // Validate name
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
    throw new Error("Agent name must only contain letters, numbers, underscores, and hyphens");
  }

  const id = randomUUID().slice(0, 8);
  db.prepare(
    "INSERT INTO agents (id, name, role, mission, tags, project_id, interval_minutes) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(id, name, role, mission, tags, projectId, intervalMinutes);

  // Sync soul.md + CLAUDE.md
  const project = db.prepare("SELECT path FROM projects WHERE id = ?").get(projectId) as { path: string } | undefined;
  const cwd = project?.path || homedir();
  if (project?.path) {
    syncAgentFiles(project.path, name, role, mission);
  }

  // Set up launchd plist
  try {
    const claudePath = findClaudeBinary();
    const cmd = buildAgentCommand(claudePath, name, role);

    const label = `com.mindboard.agent.${name}`;
    const plistContent = generatePlist(label, cmd, intervalMinutes * 60, cwd);
    const plistPath = getPlistPath(name);

    mkdirSync(join(homedir(), "Library", "LaunchAgents"), { recursive: true });
    writeFileSync(plistPath, plistContent);
    execSync(`launchctl load "${plistPath}"`, { encoding: "utf-8" });
  } catch (err: any) {
    // Agent is registered in DB but launchd failed — log but don't block
    console.error("launchd setup failed:", err.message);
  }

  return { id, name };
});

ipcMain.handle("agents:update", (_e, agentId: string, fields: { role?: string; mission?: string; tags?: string; interval_minutes?: number }) => {
  const agent = db.prepare("SELECT * FROM agents WHERE id = ?").get(agentId) as any;
  if (!agent) throw new Error(`Agent not found: ${agentId}`);

  const updates: string[] = [];
  const params: any[] = [];

  if (fields.role !== undefined) { updates.push("role = ?"); params.push(fields.role); }
  if (fields.mission !== undefined) { updates.push("mission = ?"); params.push(fields.mission); }
  if (fields.tags !== undefined) { updates.push("tags = ?"); params.push(fields.tags); }
  if (fields.interval_minutes !== undefined) { updates.push("interval_minutes = ?"); params.push(fields.interval_minutes); }

  if (updates.length > 0) {
    params.push(agentId);
    db.prepare(`UPDATE agents SET ${updates.join(", ")} WHERE id = ?`).run(...params);
  }

  // Sync files and regenerate plist
  const updated = db.prepare("SELECT * FROM agents WHERE id = ?").get(agentId) as any;
  const project = db.prepare("SELECT path FROM projects WHERE id = ?").get(updated.project_id) as { path: string } | undefined;
  const cwd = project?.path || homedir();

  // Update soul.md + CLAUDE.md
  if (project?.path) {
    syncAgentFiles(project.path, updated.name, updated.role, updated.mission);
  }

  // Regenerate plist if interval or role changed
  if (fields.interval_minutes !== undefined || fields.role !== undefined || fields.mission !== undefined) {
    try {
      const claudePath = findClaudeBinary();
      const cmd = buildAgentCommand(claudePath, updated.name, updated.role);
      const label = `com.mindboard.agent.${updated.name}`;
      const plistContent = generatePlist(label, cmd, updated.interval_minutes * 60, cwd);
      const plistPath = getPlistPath(updated.name);

      try { execSync(`launchctl unload "${plistPath}"`, { stdio: "pipe" }); } catch { /* ok */ }
      writeFileSync(plistPath, plistContent);
      execSync(`launchctl load "${plistPath}"`, { stdio: "pipe" });
    } catch (err: any) {
      console.error("Failed to update plist:", err.message);
    }
  }

  return { ok: true };
});

ipcMain.handle("agents:getCommand", (_e, agentId: string) => {
  const agent = db.prepare("SELECT * FROM agents WHERE id = ?").get(agentId) as any;
  if (!agent) throw new Error(`Agent not found: ${agentId}`);
  const project = db.prepare("SELECT path FROM projects WHERE id = ?").get(agent.project_id) as { path: string } | undefined;
  const cwd = project?.path || homedir();
  try {
    const claudePath = findClaudeBinary();
    const cmd = buildAgentCommand(claudePath, agent.name, agent.role);
    return `cd ${cwd}\n${cmd.join(" \\\n  ")}`;
  } catch {
    const prompt = `You are "${agent.name}", role: ${agent.role}. Run \`mindboard poll ${agent.name}\` first. Handle @mentions, then continue your current task, then claim a new issue. Follow the workflow in .claude/soul.md.`;
    return `cd ${cwd}\nclaude --dangerously-skip-permissions -p "${prompt}"`;
  }
});

ipcMain.handle("agents:logs", (_e, agentName: string, tail: number = 100) => {
  const logDir = join(homedir(), ".mindboard", "logs");
  const label = `com.mindboard.agent.${agentName}`;
  const outPath = join(logDir, label + ".out.log");
  const errPath = join(logDir, label + ".err.log");

  const readTail = (p: string): string => {
    if (!existsSync(p)) return "";
    const content = readFileSync(p, "utf-8");
    const lines = content.split("\n");
    return lines.slice(-tail).join("\n");
  };

  return {
    stdout: readTail(outPath),
    stderr: readTail(errPath),
  };
});

ipcMain.handle("agents:testRun", (_e, agentId: string) => {
  const agent = db.prepare("SELECT * FROM agents WHERE id = ?").get(agentId) as any;
  if (!agent) throw new Error(`Agent not found: ${agentId}`);

  const project = db.prepare("SELECT path FROM projects WHERE id = ?").get(agent.project_id) as { path: string } | undefined;
  const cwd = project?.path || homedir();

  try {
    const claudePath = findClaudeBinary();
    const cmd = buildAgentCommand(claudePath, agent.name, agent.role);

    // Sync files before test run
    if (project?.path) {
      syncAgentFiles(project.path, agent.name, agent.role, agent.mission);
    }

    // Run claude in background (detached), non-blocking
    const child = spawn(cmd[0], cmd.slice(1), {
      cwd,
      detached: true,
      stdio: "ignore",
      env: { ...process.env },
    });
    child.unref();

    return { ok: true, pid: child.pid };
  } catch (err: any) {
    throw new Error(`Test run failed: ${err.message}`);
  }
});

ipcMain.handle("agents:delete", (_e, agentId: string) => {
  const agent = db.prepare("SELECT name FROM agents WHERE id = ?").get(agentId) as { name: string } | undefined;
  if (!agent) throw new Error(`Agent not found: ${agentId}`);

  // Unload and remove plist
  const plistPath = getPlistPath(agent.name);
  unloadPlist(plistPath);

  // Remove from database
  db.prepare("DELETE FROM agents WHERE id = ?").run(agentId);
  return { ok: true };
});

// Issues
ipcMain.handle("issues:list", (_e, projectId?: number, status?: string, assignee?: string) => {
  let sql = "SELECT * FROM issues WHERE 1=1";
  const params: (string | number)[] = [];
  if (projectId) { sql += " AND project_id = ?"; params.push(projectId); }
  if (status) { sql += " AND status = ?"; params.push(status); }
  if (assignee) { sql += " AND assignee = ?"; params.push(assignee); }
  sql += " ORDER BY sort_order ASC, id ASC";
  return db.prepare(sql).all(...params);
});

ipcMain.handle("issues:create", (_e, projectId: number, title: string, body: string, priority: string, tags: string, creator: string, category?: string) => {
  const cat = category || "requirement";
  const result = db.prepare(
    "INSERT INTO issues (project_id, title, body, priority, tags, creator, category) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(projectId, title, body, priority, tags, creator, cat);
  return { id: result.lastInsertRowid };
});

ipcMain.handle("issues:show", (_e, id: number) => {
  return db.prepare("SELECT * FROM issues WHERE id = ?").get(id);
});

ipcMain.handle("issues:claim", (_e, id: number, agent: string) => {
  const row = db.prepare("SELECT version FROM issues WHERE id = ?").get(id) as { version: number } | undefined;
  if (!row) throw new Error(`Issue #${id} not found`);
  const result = db.prepare(
    `UPDATE issues SET assignee = ?, status = 'Doing', version = version + 1, updated_at = datetime('now')
     WHERE id = ? AND status = 'Open' AND assignee IS NULL AND version = ?`
  ).run(agent, id, row.version);
  if (result.changes === 0) throw new Error(`Claim failed: issue #${id} is not available`);
  return { ok: true };
});

ipcMain.handle("issues:update", (_e, id: number, summary: string) => {
  const result = db.prepare(
    `UPDATE issues SET body = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?`
  ).run(summary, id);
  if (result.changes === 0) throw new Error(`Issue #${id} not found`);
  return { ok: true };
});

ipcMain.handle("issues:submit", (_e, id: number, agent: string, note: string) => {
  const issue = db.prepare("SELECT * FROM issues WHERE id = ?").get(id) as any;
  if (!issue) throw new Error(`Issue #${id} not found`);
  if (issue.assignee !== agent) throw new Error(`Issue #${id} not assigned to ${agent}`);
  if (issue.status !== "Doing") throw new Error(`Issue #${id} is not in Doing status`);

  db.prepare(
    `UPDATE issues SET status = 'Done', version = version + 1, updated_at = datetime('now') WHERE id = ?`
  ).run(id);
  db.prepare("INSERT INTO comments (issue_id, author, body, mentions) VALUES (?, ?, ?, '[]')").run(id, agent, `[done] ${note}`);

  // Chain: find agents with relevant roles and @mention them
  const projectAgents = db.prepare("SELECT name, role FROM agents WHERE project_id = ? AND name != ?").all(issue.project_id, agent) as any[];
  const mentionNames: string[] = [];
  for (const a of projectAgents) {
    const roleLower = (a.role || "").toLowerCase();
    if (roleLower.includes("test") || roleLower.includes("qa") || roleLower.includes("review") || roleLower.includes("审")) {
      mentionNames.push(a.name);
    }
  }
  if (mentionNames.length > 0) {
    const mentionText = mentionNames.map((n) => `@${n}`).join(" ");
    const chainBody = `Task completed by ${agent}. ${mentionText} please review/test.`;
    const mentionsJson = JSON.stringify(mentionNames);
    db.prepare("INSERT INTO comments (issue_id, author, body, mentions) VALUES (?, ?, ?, ?)").run(id, agent, chainBody, mentionsJson);
  }

  return { ok: true };
});

ipcMain.handle("issues:close", (_e, id: number) => {
  const result = db.prepare(
    `UPDATE issues SET status = 'Closed', version = version + 1, updated_at = datetime('now') WHERE id = ?`
  ).run(id);
  if (result.changes === 0) throw new Error(`Issue #${id} not found`);
  return { ok: true };
});

ipcMain.handle("issues:reopen", (_e, id: number) => {
  const result = db.prepare(
    `UPDATE issues SET status = 'Open', assignee = NULL, version = version + 1, updated_at = datetime('now')
     WHERE id = ? AND status = 'Closed'`
  ).run(id);
  if (result.changes === 0) throw new Error(`Reopen failed`);
  return { ok: true };
});

ipcMain.handle("issues:reorder", (_e, updates: { id: number; sort_order: number }[]) => {
  const stmt = db.prepare("UPDATE issues SET sort_order = ?, updated_at = datetime('now') WHERE id = ?");
  const tx = db.transaction((items: { id: number; sort_order: number }[]) => {
    for (const item of items) {
      stmt.run(item.sort_order, item.id);
    }
  });
  tx(updates);
  return { ok: true };
});

ipcMain.handle("projects:updateMission", (_e, id: number, mission: string) => {
  db.prepare("UPDATE projects SET mission = ? WHERE id = ?").run(mission, id);
  return { ok: true };
});

// File-based mission: directly read/write CLAUDE.md
ipcMain.handle("projects:readMission", (_e, id: number) => {
  const project = db.prepare("SELECT path FROM projects WHERE id = ?").get(id) as { path: string } | undefined;
  if (!project?.path) return "";
  const claudeMdPath = join(project.path, "CLAUDE.md");
  if (!existsSync(claudeMdPath)) return "";
  return readFileSync(claudeMdPath, "utf-8");
});

ipcMain.handle("projects:saveMission", (_e, id: number, content: string) => {
  const project = db.prepare("SELECT path FROM projects WHERE id = ?").get(id) as { path: string } | undefined;
  if (!project?.path) throw new Error("Project has no workspace path");
  writeFileSync(join(project.path, "CLAUDE.md"), content);
  return { ok: true };
});

// Comments
ipcMain.handle("comments:list", (_e, issueId: number) => {
  return db.prepare(
    "SELECT id, author, body, mentions, created_at FROM comments WHERE issue_id = ? ORDER BY id"
  ).all(issueId);
});

ipcMain.handle("comments:add", (_e, issueId: number, author: string, body: string) => {
  const mentions = JSON.stringify((body.match(/@(\w+)/g) || []).map((m: string) => m.slice(1)));
  db.prepare("INSERT INTO comments (issue_id, author, body, mentions) VALUES (?, ?, ?, ?)").run(issueId, author, body, mentions);
  return { ok: true };
});

// Poll (agent task check)
ipcMain.handle("poll", (_e, agentId: string) => {
  const agent = db.prepare("SELECT * FROM agents WHERE id = ? OR name = ?").get(agentId, agentId) as any;
  if (!agent) throw new Error(`Agent "${agentId}" not found`);
  const agentTags: string[] = JSON.parse(agent.tags);
  const currentTask = agent.project_id
    ? db.prepare(
        "SELECT * FROM issues WHERE assignee = ? AND status = 'Doing' AND project_id = ? ORDER BY priority DESC LIMIT 1"
      ).get(agent.name, agent.project_id)
    : db.prepare(
        "SELECT * FROM issues WHERE assignee = ? AND status = 'Doing' ORDER BY priority DESC LIMIT 1"
      ).get(agent.name);
  let openIssues: any[];
  if (agentTags.length > 0) {
    const all = db.prepare("SELECT * FROM issues WHERE status = 'Open' AND project_id = ? ORDER BY sort_order ASC, priority DESC, id ASC").all(agent.project_id) as any[];
    openIssues = all.filter((issue) => {
      const issueTags: string[] = JSON.parse(issue.tags);
      // Issue with no tags is visible to everyone
      return issueTags.length === 0 || issueTags.some((t) => agentTags.includes(t));
    });
  } else {
    openIssues = db.prepare("SELECT * FROM issues WHERE status = 'Open' AND project_id = ? ORDER BY sort_order ASC, priority DESC, id ASC").all(agent.project_id);
  }
  const mentions = agent.project_id
    ? db.prepare(
        `SELECT c.*, i.title as issue_title FROM comments c JOIN issues i ON c.issue_id = i.id
         WHERE c.mentions LIKE ? AND i.project_id = ? ORDER BY c.id DESC LIMIT 20`
      ).all(`%"${agent.name}"%`, agent.project_id)
    : db.prepare(
        `SELECT c.*, i.title as issue_title FROM comments c JOIN issues i ON c.issue_id = i.id
         WHERE c.mentions LIKE ? ORDER BY c.id DESC LIMIT 20`
      ).all(`%"${agent.name}"%`);
  return { currentTask: currentTask || null, openIssues, mentions };
});

// Schedule agent (create/reload plist)
ipcMain.handle("agents:schedule", (_e, agentId: string) => {
  const agent = db.prepare("SELECT * FROM agents WHERE id = ?").get(agentId) as any;
  if (!agent) throw new Error(`Agent not found: ${agentId}`);
  const project = db.prepare("SELECT path FROM projects WHERE id = ?").get(agent.project_id) as { path: string } | undefined;
  const cwd = project?.path || homedir();

  const claudePath = findClaudeBinary();
  const cmd = buildAgentCommand(claudePath, agent.name, agent.role);
  const label = `com.mindboard.agent.${agent.name}`;
  const plistContent = generatePlist(label, cmd, agent.interval_minutes * 60, cwd);
  const plistPath = getPlistPath(agent.name);

  mkdirSync(join(homedir(), "Library", "LaunchAgents"), { recursive: true });
  try { execSync(`launchctl unload "${plistPath}"`, { stdio: "pipe" }); } catch { /* ok */ }
  writeFileSync(plistPath, plistContent);
  execSync(`launchctl load "${plistPath}"`, { encoding: "utf-8" });

  // Sync files
  if (project?.path) {
    syncAgentFiles(project.path, agent.name, agent.role, agent.mission);
    initWorkspaceDir(project.path);
  }

  return { ok: true };
});

ipcMain.handle("agents:unschedule", (_e, agentId: string) => {
  const agent = db.prepare("SELECT * FROM agents WHERE id = ?").get(agentId) as any;
  if (!agent) throw new Error(`Agent not found: ${agentId}`);
  const plistPath = getPlistPath(agent.name);
  unloadPlist(plistPath);
  return { ok: true };
});

// Agent status via launchctl
ipcMain.handle("agents:statusAll", (_e, agentNames: string[]) => {
  const logDir = join(homedir(), ".mindboard", "logs");
  const result: Record<string, { loaded: boolean; running: boolean; pid: number | null; lastExitStatus: number | null; lastRunAt: string | null; intervalMinutes: number }> = {};
  for (const name of agentNames) {
    const label = `com.mindboard.agent.${name}`;
    const agent = db.prepare("SELECT interval_minutes FROM agents WHERE name = ?").get(name) as { interval_minutes: number } | undefined;
    const intervalMinutes = agent?.interval_minutes || 30;

    // Get last run time from log file mtime
    let lastRunAt: string | null = null;
    const outLog = join(logDir, label + ".out.log");
    try {
      const stat = statSync(outLog);
      lastRunAt = stat.mtime.toISOString();
    } catch { /* no log yet */ }

    try {
      const output = execSync(`launchctl list "${label}"`, { encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] });
      const pid = output.match(/"PID"\s*=\s*(\d+)/)?.[1];
      const lastExit = output.match(/"LastExitStatus"\s*=\s*(\d+)/)?.[1];
      result[name] = { loaded: true, running: !!pid, pid: pid ? Number(pid) : null, lastExitStatus: lastExit ? Number(lastExit) : null, lastRunAt, intervalMinutes };
    } catch {
      result[name] = { loaded: false, running: false, pid: null, lastExitStatus: null, lastRunAt, intervalMinutes };
    }
  }
  return result;
});

// Topics (Discussions)
ipcMain.handle("topics:list", (_e, projectId?: number) => {
  if (projectId) {
    return db.prepare("SELECT * FROM topics WHERE project_id = ? ORDER BY updated_at DESC").all(projectId);
  }
  return db.prepare("SELECT * FROM topics ORDER BY updated_at DESC").all();
});

ipcMain.handle("topics:create", (_e, projectId: number, title: string, body: string, author: string) => {
  const result = db.prepare(
    "INSERT INTO topics (project_id, title, body, author) VALUES (?, ?, ?, ?)"
  ).run(projectId, title, body, author);
  return { id: result.lastInsertRowid };
});

ipcMain.handle("topics:show", (_e, id: number) => {
  return db.prepare("SELECT * FROM topics WHERE id = ?").get(id);
});

ipcMain.handle("topics:comments:list", (_e, topicId: number) => {
  return db.prepare(
    "SELECT id, author, body, mentions, created_at FROM comments WHERE topic_id = ? ORDER BY id"
  ).all(topicId);
});

ipcMain.handle("topics:comments:add", (_e, topicId: number, author: string, body: string) => {
  const mentions = JSON.stringify((body.match(/@(\w+)/g) || []).map((m: string) => m.slice(1)));
  db.prepare("INSERT INTO comments (issue_id, topic_id, author, body, mentions) VALUES (0, ?, ?, ?, ?)").run(topicId, author, body, mentions);
  db.prepare("UPDATE topics SET updated_at = datetime('now') WHERE id = ?").run(topicId);
  return { ok: true };
});

// --- Window ---
let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    webPreferences: {
      preload: join(__dirname, "../../electron/preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
    titleBarStyle: "hiddenInset",
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(join(__dirname, "../../dist-ui/index.html"));
  }
}

app.whenReady().then(() => {
  ensureCLI();
  createWindow();
});
app.on("window-all-closed", () => app.quit());
