#!/usr/bin/env node
import "./load-typescript.mjs";
import { constants } from "node:os";

const { searchPathOnly } = await import("../src/program-launch.ts");
searchPathOnly();
const { parseCommandLine, runCli } = await import("../src/cli.ts");

const request = parseCommandLine(process.argv.slice(2));
const io = { out: text => process.stdout.write(text), err: text => process.stderr.write(text) };

if (request.command === "tool") {
  // A tool's commands run in process groups of their own, which a signal to pdd-kit never reaches: the first SIGINT,
  // SIGTERM or SIGHUP stops them through the tool's abort signal, and pdd-kit exits once they have ended.
  const [backend, tool, ...rest] = request.args;
  const stop = new AbortController();
  let stoppedBy;
  for (const name of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.once(name, () => {
      stoppedBy ??= name;
      stop.abort(new Error(`pdd-kit tool was stopped by ${name}`));
    });
  }
  // An agent runs a status line every few seconds and a hook after each tool, within a time limit of its own: they load
  // only what draws the line, not every backend.
  const forAgent = backend === "progress" && (tool === "status-line" || tool === "hook");
  const exitCode = forAgent
    ? await (await import("../src/progress/agent-cli.ts")).runAgentProgress(tool, rest, io, process.stdin, stop.signal)
    : await (await import("../src/backends/tool-cli.ts")).runTool(backend, tool, rest, io, stop.signal);
  process.exitCode = stoppedBy === undefined ? exitCode : 128 + constants.signals[stoppedBy];
} else if (request.command === "mcp") {
  const { runMcpServer } = await import("../src/mcp/server.ts");
  await runMcpServer({ cwd: process.cwd() });
} else if (request.command === "setup" || request.command === "uninstall") {
  let setup;
  try {
    setup = await import("@githubnext/pdd-kit-setup");
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error;
    process.stderr.write(`pdd-kit ${request.command} comes with the full PDD Kit install; install PDD Kit with its installer, then run this again.\n`);
    process.exit(1);
  }
  // Setup asks before it adds a status line, and uninstall before it removes anything, when a person is at the
  // terminal to answer.
  const { createInterface } = await import("node:readline/promises");
  const ask = async question => {
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    try {
      return await prompt.question(question);
    } finally {
      prompt.close();
    }
  };
  const asking = { ...io, ...(process.stdin.isTTY ? { ask } : {}) };
  process.exitCode = await (request.command === "setup" ? setup.runSetup(request.args, asking) : setup.runUninstall(request.args, asking));
} else {
  process.exitCode = await runCli(request, io);
}
