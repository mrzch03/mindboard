import { Command } from "commander";
import db from "../db.js";
import { info, error, table, extractMentions } from "../utils.js";

const comment = new Command("comment").description("Issue comments");

comment
  .command("add <issue-id>")
  .description("Add a comment to an issue")
  .requiredOption("--author <author>", "Comment author")
  .requiredOption("--body <body>", "Comment body")
  .action((issueId: string, opts: { author: string; body: string }) => {
    const issue = db.prepare("SELECT id FROM issues WHERE id = ?").get(Number(issueId));
    if (!issue) error(`Issue #${issueId} not found`);
    const mentions = JSON.stringify(extractMentions(opts.body));
    db.prepare(
      "INSERT INTO comments (issue_id, author, body, mentions) VALUES (?, ?, ?, ?)",
    ).run(Number(issueId), opts.author, opts.body, mentions);
    info(`Comment added to issue #${issueId}`);
  });

comment
  .command("list <issue-id>")
  .description("List comments for an issue")
  .action((issueId: string) => {
    const rows = db
      .prepare("SELECT id, author, body, mentions, created_at FROM comments WHERE issue_id = ? ORDER BY id")
      .all(Number(issueId));
    table(rows as Record<string, unknown>[]);
  });

export default comment;
