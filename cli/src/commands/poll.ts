import { Command } from "commander";
import db from "../db.js";
import { error } from "../utils.js";

interface AgentRow {
  id: string;
  name: string;
  role: string;
  tags: string;
  project_id: number | null;
}

const poll = new Command("poll")
  .argument("<agent-id>", "Agent ID or name")
  .description("Poll for agent tasks and mentions (JSON output)")
  .action((agentId: string) => {
    // Find agent by id or name
    const agent = (db
      .prepare("SELECT * FROM agents WHERE id = ? OR name = ?")
      .get(agentId, agentId) as AgentRow | undefined);
    if (!agent) error(`Agent "${agentId}" not found`);

    const agentTags: string[] = JSON.parse(agent!.tags);

    // Current assigned task (scoped to project)
    const currentTask = agent!.project_id
      ? db.prepare(
          "SELECT * FROM issues WHERE assignee = ? AND status = 'Doing' AND project_id = ? ORDER BY priority DESC LIMIT 1",
        ).get(agent!.name, agent!.project_id)
      : db.prepare(
          "SELECT * FROM issues WHERE assignee = ? AND status = 'Doing' ORDER BY priority DESC LIMIT 1",
        ).get(agent!.name);

    // Open issues matching agent tags, scoped to project, sorted by sort_order
    let openIssues: unknown[];
    const projectFilter = agent!.project_id
      ? "AND project_id = ?"
      : "";
    const projectParams = agent!.project_id ? [agent!.project_id] : [];

    if (agentTags.length > 0) {
      const all = db
        .prepare(`SELECT * FROM issues WHERE status = 'Open' ${projectFilter} ORDER BY sort_order ASC, priority DESC, id ASC`)
        .all(...projectParams) as { tags: string }[];
      openIssues = all.filter((issue) => {
        const issueTags: string[] = JSON.parse(issue.tags);
        return issueTags.length === 0 || issueTags.some((t) => agentTags.includes(t));
      });
    } else {
      openIssues = db
        .prepare(`SELECT * FROM issues WHERE status = 'Open' ${projectFilter} ORDER BY sort_order ASC, priority DESC, id ASC`)
        .all(...projectParams);
    }

    // Recent mentions (scoped to project)
    const mentions = agent!.project_id
      ? db.prepare(
          `SELECT c.*, i.title as issue_title
           FROM comments c JOIN issues i ON c.issue_id = i.id
           WHERE c.mentions LIKE ? AND i.project_id = ?
           ORDER BY c.id DESC LIMIT 20`,
        ).all(`%"${agent!.name}"%`, agent!.project_id)
      : db.prepare(
          `SELECT c.*, i.title as issue_title
           FROM comments c JOIN issues i ON c.issue_id = i.id
           WHERE c.mentions LIKE ?
           ORDER BY c.id DESC LIMIT 20`,
        ).all(`%"${agent!.name}"%`);

    console.log(JSON.stringify({ currentTask: currentTask || null, openIssues, mentions }, null, 2));
  });

export default poll;
