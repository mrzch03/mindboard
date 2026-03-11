// Build script: create a self-contained CLI tarball for distribution.
// 1. Copy esbuild bundle into a temp package dir
// 2. Write a minimal package.json with bin + deps
// 3. npm pack → dist-cli/mindboard-cli.tgz

import { mkdirSync, copyFileSync, writeFileSync, rmSync, renameSync, readdirSync } from "fs";
import { join, dirname } from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const tmpDir = join(root, "dist-cli", "_pkg");

// Clean
rmSync(tmpDir, { recursive: true, force: true });
mkdirSync(tmpDir, { recursive: true });

// Copy bundle
copyFileSync(join(root, "dist-cli", "mindboard.cjs"), join(tmpDir, "mindboard.cjs"));

// Write package.json
writeFileSync(join(tmpDir, "package.json"), JSON.stringify({
  name: "mindboard",
  version: "0.1.0",
  description: "Agent 协作看板 CLI",
  bin: { mindboard: "./mindboard.cjs" },
  dependencies: { "better-sqlite3": "^11.7.0" },
}, null, 2));

// npm pack
execSync("npm pack", { cwd: tmpDir, stdio: "pipe" });

// Move tgz to dist-cli/
const tgz = readdirSync(tmpDir).find(f => f.endsWith(".tgz"));
renameSync(join(tmpDir, tgz), join(root, "dist-cli", "mindboard-cli.tgz"));

// Clean temp
rmSync(tmpDir, { recursive: true, force: true });

console.log("✓ dist-cli/mindboard-cli.tgz");
