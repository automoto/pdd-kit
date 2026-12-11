#!/usr/bin/env node
// Runs one of pdd-setup's install commands while holding the install lock of the tool it installs, the lock pdd-kit's
// own install of that tool takes (src/backends/install.ts), so two installs of the tool never run at once:
//
//   node install-lock.mjs <tool> <version> -- <program> [argument…]
//
// `pdd-kit tool <backend> knowledge` prints an install command that names its tool (Command.lock) this way. It exits
// with the command's status, 2 when it is called otherwise, and 1 when the lock can't be taken.
import "../register-typescript.mjs";

const { runUnderInstallLock, ToolInstallStop } = await import("../src/backends/install.ts");

const [tool, version, separator, ...argv] = process.argv.slice(2);
if (!tool || !version || separator !== "--" || argv.length === 0) {
  console.error("usage: node install-lock.mjs <tool> <version> -- <program> [argument…]");
  process.exit(2);
}
const stop = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => stop.abort(new Error(`stopped by ${signal}`)));
try {
  process.exitCode = await runUnderInstallLock(tool, version, argv, stop.signal);
} catch (error) {
  if (!(error instanceof ToolInstallStop)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
