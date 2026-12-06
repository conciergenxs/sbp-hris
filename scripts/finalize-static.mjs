// After `vite build`, TanStack Start's SPA mode leaves the app shell at
// dist/client/_shell.html. Copy it to index.html (served for "/") and
// 404.html (the SPA fallback most static hosts use), so dist/client can be
// deployed to any static file host as-is.
import { copyFileSync, existsSync } from "node:fs";

const shell = "dist/client/_shell.html";
if (!existsSync(shell)) {
  console.error(`finalize-static: ${shell} not found — did the build run?`);
  process.exit(1);
}
copyFileSync(shell, "dist/client/index.html");
copyFileSync(shell, "dist/client/404.html");
console.log("finalize-static: wrote dist/client/index.html and 404.html");
