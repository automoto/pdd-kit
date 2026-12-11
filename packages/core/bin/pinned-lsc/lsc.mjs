#!/usr/bin/env node
// PDD Kit's `lsc`, which `pdd-kit tool env` puts on a session's PATH: it runs the pinned lsc that pdd-kit installed in
// its tools folder, the entry lscPackage checked, with this node and the arguments as given, when lscLaunch takes it
// (src/session.ts). Anything else stops it with one line on stderr, exit 1, and never runs another lsc.
import "../load-typescript.mjs";
import { constants } from "node:os";

const { searchPathOnly, spawnProgramSync, thisNode } = await import("../../src/program-launch.ts");
searchPathOnly();
const { lscLaunch } = await import("../../src/session.ts");
const launch = lscLaunch(process.env, process.cwd());
if ("problem" in launch) {
  process.stderr.write(`lsc: PDD Kit runs no lsc here: ${launch.problem}.\n`);
  process.exit(1);
}
const ran = spawnProgramSync(thisNode, [launch.entry, ...process.argv.slice(2)], { stdio: "inherit" });
if (ran.error) {
  process.stderr.write(`lsc: PDD Kit couldn't start the pinned lsc at ${launch.entry}: ${ran.error.message}.\n`);
  process.exit(1);
}
if (ran.signal) {
  process.kill(process.pid, ran.signal);
  process.exit(128 + (constants.signals[ran.signal] ?? 0));
}
process.exit(ran.status ?? 1);
