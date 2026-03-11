import { Command } from "commander";
import db from "../db.js";
import { info, error, table, resolveProject } from "../utils.js";

const issue = new Command("issue").description("Issue lifecycle management");

issue
  .command("create <title>")
  .description("Create a new issue")
  .option("--body <body>", "Issue body", "")
  .option("--priority <priority>", "Priority (low/medium/high)", "medium")
  .option("--tags <tags>", "Comma-separated tags", "")
  .option("--creator <creator>", "Creator name", "human")
  .action(
    (title: string, opts: { body: string; priority: string; tags: string; creator: string }) => {
      const tags = opts.tags
        ? JSON.stringify(opts.tags.split(",").map((t) => t.trim()))
        : "[]";
      const project = resolveProject();
      const result = db
        .prepare(
          "INSERT INTO issues (title, body, priority, tags, creator, project_id) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(title, opts.body, opts.priority, tags, opts.creator, project?.id ?? null);
      info(`Issue #${result.lastInsertRowid} created: ${title}`);
    },
  );

issue
  .command("list")
  .description("List issues")
  .option("--status <status>", "Filter by status")
  .option("--assignee <assignee>", "Filter by assignee")
  .action((opts: { status?: string; assignee?: string }) => {
    const project = resolveProject();
    let sql = "SELECT id, title, status, priority, assignee, tags, created_at FROM issues WHERE 1=1";
    const params: (string | number)[] = [];
    if (project) {
      sql += " AND project_id = ?";
      params.push(project.id);
    }
    if (opts.status) {
      sql += " AND status = ?";
      params.push(opts.status);
    }
    if (opts.assignee) {
      sql += " AND assignee = ?";
      params.push(opts.assignee);
    }
    sql += " ORDER BY id DESC";
    const rows = db.prepare(sql).all(...params);
    table(rows as Record<string, unknown>[]);
  });

issue
  .command("show <id>")
  .description("Show issue details")
  .action((id: string) => {
    const row = db.prepare("SELECT * FROM issues WHERE id = ?").get(Number(id));
    if (!row) error(`Issue #${id} not found`);
    console.log(row);
  });

issue
  .command("claim <id>")
  .description("Claim an issue (optimistic lock)")
  .requiredOption("--agent <agent>", "Agent ID or name")
  .action((id: string, opts: { agent: string }) => {
    const issueRow = db.prepare("SELECT version FROM issues WHERE id = ?").get(Number(id)) as
      | { version: number }
      | undefined;
    if (!issueRow) error(`Issue #${id} not found`);
    const result = db
      .prepare(
        `UPDATE issues SET assignee = ?, status = 'Doing', version = version + 1, updated_at = datetime('now')
         WHERE id = ? AND status = 'Open' AND assignee IS NULL AND version = ?`,
      )
      .run(opts.agent, Number(id), issueRow!.version);
    if (result.changes === 0) error(`Claim failed: issue #${id} is not available`);
    info(`Issue #${id} claimed by ${opts.agent}`);
  });

issue
  .command("update <id>")
  .description("Update issue progress")
  .requiredOption("--summary <text>", "Progress summary")
  .action((id: string, opts: { summary: string }) => {
    const result = db
      .prepare(
        `UPDATE issues SET body = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?`,
      )
      .run(opts.summary, Number(id));
    if (result.changes === 0) error(`Issue #${id} not found`);
    info(`Issue #${id} updated`);
  });

issue
  .command("done <id>")
  .description("Mark issue as done")
  .requiredOption("--agent <agent>", "Agent ID or name")
  .requiredOption("--note <text>", "Submission note")
  .action((id: string, opts: { agent: string; note: string }) => {
    const result = db
      .prepare(
        `UPDATE issues SET status = 'Done', version = version + 1, updated_at = datetime('now')
         WHERE id = ? AND assignee = ? AND status = 'Doing'`,
      )
      .run(Number(id), opts.agent);
    if (result.changes === 0) error(`Submit failed: issue #${id} not assigned to ${opts.agent}`);
    // Add a comment for the submission note
    db.prepare("INSERT INTO comments (issue_id, author, body, mentions) VALUES (?, ?, ?, '[]')").run(
      Number(id),
      opts.agent,
      `[submit] ${opts.note}`,
    );
    info(`Issue #${id} submitted for review`);
  });

issue
  .command("close <id>")
  .description("Close an issue")
  .requiredOption("--by <creator>", "Who is closing")
  .action((id: string, opts: { by: string }) => {
    const result = db
      .prepare(
        `UPDATE issues SET status = 'Closed', version = version + 1, updated_at = datetime('now') WHERE id = ?`,
      )
      .run(Number(id));
    if (result.changes === 0) error(`Issue #${id} not found`);
    info(`Issue #${id} closed by ${opts.by}`);
  });

issue
  .command("reopen <id>")
  .description("Reopen a closed issue")
  .action((id: string) => {
    const result = db
      .prepare(
        `UPDATE issues SET status = 'Open', assignee = NULL, version = version + 1, updated_at = datetime('now')
         WHERE id = ? AND status = 'Closed'`,
      )
      .run(Number(id));
    if (result.changes === 0) error(`Reopen failed: issue #${id} not found or not closed`);
    info(`Issue #${id} reopened`);
  });

export default issue;
