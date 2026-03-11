import { spawn, execSync } from "child_process";
import { createServer } from "vite";

async function main() {
  // Build electron TypeScript
  console.log("[1/3] Building electron main process...");
  execSync("npx tsc -p tsconfig.electron.json", { stdio: "inherit" });

  // Rebuild native modules for Electron
  console.log("[2/3] Rebuilding native modules for Electron...");
  execSync("npx @electron/rebuild -m .", { stdio: "inherit" });

  // Start Vite dev server
  console.log("[3/3] Starting Vite dev server...");
  const vite = await createServer({ configFile: "vite.config.ts" });
  await vite.listen();
  const url = `http://localhost:${vite.config.server.port}`;
  console.log(`\nVite: ${url}`);
  console.log("Launching Electron...\n");

  // Start Electron
  const electronPath = (await import("electron")).default;
  const electron = spawn(String(electronPath), ["."], {
    env: { ...process.env, VITE_DEV_SERVER_URL: url },
    stdio: "inherit",
  });

  electron.on("close", (code) => {
    vite.close();
    // Restore native modules for Node.js CLI
    console.log("\nRestoring native modules for Node.js CLI...");
    try {
      execSync("npm rebuild better-sqlite3", { stdio: "inherit" });
    } catch {}
    process.exit(code ?? 0);
  });
}

main().catch(console.error);
