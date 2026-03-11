import { Command } from "commander";
import { randomUUID } from "crypto";
import { execSync } from "child_process";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import db from "../db.js";
import { info, error, table, resolveProject } from "../utils.js";

// --- Shared helpers (mirroring electron/main.ts logic) ---

function findClaudeBinary(): string {
  try {
    return execSync("which claude", { encoding: "utf-8" }).trim();
  } catch {
    const fallbacks = [
      join(homedir(), ".claude", "local", "claude"),
      "/usr/local/bin/claude",
      join(homedir(), ".npm-global", "bin", "claude"),
    ];
    for (const p of fallbacks) {
      if (existsSync(p)) return p;
    }
    throw new Error("Could not find claude binary. Install it or add it to PATH.");
  }
}

function buildAgentCommand(claudePath: string, name: string, role: string): string[] {
  const prompt = [
    `You are "${name}", role: ${role}.`,
    `Run \`mindboard poll ${name}\` first.`,
    `Handle @mentions, then continue your current task, then claim a new issue.`,
    `Follow the workflow in .claude/soul.md. Use the mindboard skill for all task operations.`,
  ].join(" ");
  return [claudePath, "--dangerously-skip-permissions", "-p", prompt];
}

function getPlistPath(name: string): string {
  return join(homedir(), "Library", "LaunchAgents", `com.mindboard.agent.${name}.plist`);
}

function generatePlist(label: string, command: string[], intervalSec: number, workingDirectory?: string): string {
  const logDir = join(homedir(), ".mindboard", "logs");
  mkdirSync(logDir, { recursive: true });
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const args = command.map((a) => `      <string>${esc(a)}</string>`).join("\n");
  const currentPath = process.env.PATH || "/usr/local/bin:/usr/bin:/bin";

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
${args}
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

function syncAgentFiles(dirPath: string, agentName: string, role: string, mission: string) {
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

function initWorkspaceSkill(dirPath: string) {
  const skillDir = join(dirPath, ".claude", "skills", "mindboard");
  mkdirSync(skillDir, { recursive: true });
  const skillPath = join(skillDir, "SKILL.md");
  if (existsSync(skillPath)) return;
  writeFileSync(skillPath, [
    "---",
    "name: mindboard",
    'description: Multi-agent collaboration via the mindboard CLI. Use when you need to poll for tasks, manage issues, coordinate with other agents, add comments, or register agents. Triggers on mindboard, poll, issue, claim, submit, agent, comment.',
    'allowed-tools: Bash(mindboard *)',
    "---",
    "",
    "# Mindboard CLI — Agent Collaboration",
    "",
    "Mindboard is a multi-agent task board. Use the `mindboard` CLI to coordinate work with other AI agents and humans.",
    "",
    "## Agent Workflow",
    "",
    "```",
    "Poll → Claim → Work → Update → Submit → (Review) → Close",
    "```",
    "",
    "1. `mindboard poll <your-name>` — check for assigned tasks, open issues, @mentions",
    '2. `mindboard issue claim <id> --agent <your-name>` — claim an open issue',
    "3. Do the work in this workspace",
    '4. `mindboard issue update <id> --summary "<progress>"` — report progress',
    '5. `mindboard issue submit <id> --agent <your-name> --note "<summary>"` — submit for review',
    '6. `mindboard comment add <issue-id> --author <your-name> --body "<message>"` — discuss',
    "",
  ].join("\n"));
}

// resolveProject is now imported from utils

function setupPlist(name: string, role: string, intervalMinutes: number, cwd: string) {
  try {
    const claudePath = findClaudeBinary();
    const cmd = buildAgentCommand(claudePath, name, role);
    const label = `com.mindboard.agent.${name}`;
    const plistContent = generatePlist(label, cmd, intervalMinutes * 60, cwd);
    const plistPath = getPlistPath(name);

    mkdirSync(join(homedir(), "Library", "LaunchAgents"), { recursive: true });
    writeFileSync(plistPath, plistContent);
    try { execSync(`launchctl unload "${plistPath}"`, { stdio: "pipe" }); } catch { /* ok */ }
    execSync(`launchctl load "${plistPath}"`, { stdio: "pipe" });
    info(`Scheduled via launchd (every ${intervalMinutes}m)`);
  } catch (err: any) {
    error(`launchd setup failed: ${err.message}`);
  }
}

// --- Commands ---

const agent = new Command("agent").description("Agent management");

agent
  .command("register <name>")
  .description("Register a new agent")
  .option("--role <role>", "Agent role", "")
  .option("--mission <mission>", "Agent mission", "")
  .option("--tags <tags>", "Comma-separated tags", "")
  .option("--interval <minutes>", "Run interval in minutes", "30")
  .action((name: string, opts: { role: string; mission: string; tags: string; interval: string }) => {
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
      error("Agent name must only contain letters, numbers, underscores, and hyphens");
      return;
    }

    const id = randomUUID().slice(0, 8);
    const tags = opts.tags ? JSON.stringify(opts.tags.split(",").map((t) => t.trim())) : "[]";
    const intervalMinutes = parseInt(opts.interval) || 30;
    const project = resolveProject();

    try {
      db.prepare(
        "INSERT INTO agents (id, name, role, mission, tags, project_id, interval_minutes) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(id, name, opts.role, opts.mission, tags, project?.id ?? null, intervalMinutes);
      info(`Agent registered: ${name} (${id})`);
    } catch (e: any) {
      if (e.message.includes("UNIQUE")) {
        error(`Agent name "${name}" already exists`);
        return;
      }
      throw e;
    }

    const cwd = project?.path || process.cwd();

    // Sync agent files (soul.md, CLAUDE.md)
    syncAgentFiles(cwd, name, opts.role, opts.mission);
    info(`Synced .claude/soul.md and CLAUDE.md`);

    // Init mindboard skill in workspace
    initWorkspaceSkill(cwd);

    // Set up launchd plist
    setupPlist(name, opts.role, intervalMinutes, cwd);
  });

agent
  .command("list")
  .description("List all agents")
  .action(() => {
    const rows = db.prepare(
      "SELECT id, name, role, tags, interval_minutes, project_id, created_at FROM agents"
    ).all() as any[];

    // Add plist status
    const enriched = rows.map((r) => {
      const plistPath = getPlistPath(r.name);
      return { ...r, scheduled: existsSync(plistPath) ? "Yes" : "No" };
    });
    table(enriched);
  });

agent
  .command("interval <name>")
  .description("Update agent execution interval")
  .requiredOption("--minutes <n>", "Interval in minutes", parseInt)
  .action((name: string, opts: { minutes: number }) => {
    if (!opts.minutes || opts.minutes < 1) {
      error("Interval must be at least 1 minute");
      return;
    }

    const result = db.prepare("UPDATE agents SET interval_minutes = ? WHERE name = ?").run(opts.minutes, name);
    if (result.changes === 0) {
      error(`Agent "${name}" not found`);
      return;
    }

    info(`Updated interval for ${name} to ${opts.minutes} minutes`);

    const plistPath = getPlistPath(name);
    if (!existsSync(plistPath)) {
      info("No launchd plist found — DB updated only");
      return;
    }

    try {
      let plist = readFileSync(plistPath, "utf-8");
      plist = plist.replace(
        /<key>StartInterval<\/key>\s*<integer>\d+<\/integer>/,
        `<key>StartInterval</key>\n    <integer>${opts.minutes * 60}</integer>`
      );
      writeFileSync(plistPath, plist);

      try { execSync(`launchctl unload "${plistPath}"`, { stdio: "pipe" }); } catch { /* ok */ }
      execSync(`launchctl load "${plistPath}"`, { stdio: "pipe" });
      info(`Reloaded launchd plist for ${name}`);
    } catch (err: any) {
      error(`Failed to reload plist: ${err.message}`);
    }
  });

agent
  .command("schedule <name>")
  .description("Create/reload launchd plist for an agent")
  .action((name: string) => {
    const row = db.prepare("SELECT * FROM agents WHERE name = ?").get(name) as any;
    if (!row) {
      error(`Agent "${name}" not found`);
      return;
    }
    const project = row.project_id
      ? db.prepare("SELECT path FROM projects WHERE id = ?").get(row.project_id) as { path: string } | undefined
      : null;
    const cwd = project?.path || process.cwd();
    setupPlist(name, row.role, row.interval_minutes, cwd);
  });

export default agent;
