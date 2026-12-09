#!/usr/bin/env node
import { installedPddKit, spawnPddKit } from "./pdd-kit.mjs";

const installed = installedPddKit();
if (!installed) {
  process.stderr.write(
    "PDD Kit's MCP server can't start: the pdd-kit command isn't on PATH. " +
      "Install PDD Kit (https://github.com/githubnext/pdd-kit), then start a new session.\n",
  );
  process.exit(127);
}

const server = spawnPddKit(installed, ["mcp"], { stdio: "inherit" });

server.on("error", (error) => {
  process.stderr.write(`PDD Kit's MCP server can't start: ${error.message}\n`);
  process.exit(127);
});

server.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => server.kill(signal));
}
