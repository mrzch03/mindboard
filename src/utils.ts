import chalk from "chalk";
import db from "./db.js";

export function resolveProject(): { id: number; path: string } | null {
  const cwd = process.cwd();
  const project = db.prepare("SELECT id, path FROM projects WHERE path = ?").get(cwd) as { id: number; path: string } | undefined;
  return project || null;
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@(\w+)/g);
  return matches ? matches.map((m) => m.slice(1)) : [];
}

export function info(msg: string) {
  console.log(chalk.green("✔"), msg);
}

export function warn(msg: string) {
  console.log(chalk.yellow("⚠"), msg);
}

export function error(msg: string) {
  console.error(chalk.red("✖"), msg);
  process.exit(1);
}

export function table(rows: Record<string, unknown>[]) {
  if (rows.length === 0) {
    console.log(chalk.dim("(empty)"));
    return;
  }
  console.table(rows);
}
