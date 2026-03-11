import { Command } from "commander";
import { randomUUID } from "crypto";
import db from "../db.js";
import { info, error, table, resolveProject } from "../utils.js";

const agent = new Command("agent").description("Agent management");

agent
  .command("register <name>")
  .description("Register a new agent")
  .option("--role <role>", "Agent role", "")
  .option("--tags <tags>", "Comma-separated tags", "")
  .action((name: string, opts: { role: string; tags: string }) => {
    const id = randomUUID().slice(0, 8);
    const tags = opts.tags ? JSON.stringify(opts.tags.split(",").map((t) => t.trim())) : "[]";
    try {
      db.prepare("INSERT INTO agents (id, name, role, tags) VALUES (?, ?, ?, ?)").run(
        id,
        name,
        opts.role,
        tags,
      );
      info(`Agent registered: ${name} (${id})`);
    } catch (e: any) {
      if (e.message.includes("UNIQUE")) error(`Agent name "${name}" already exists`);
      throw e;
    }
  });

agent
  .command("list")
  .description("List all agents")
  .action(() => {
    const project = resolveProject();
    const rows = project
      ? db.prepare("SELECT id, name, role, tags, created_at FROM agents WHERE project_id = ?").all(project.id)
      : db.prepare("SELECT id, name, role, tags, created_at FROM agents").all();
    table(rows as Record<string, unknown>[]);
  });

export default agent;
