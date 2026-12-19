#!/usr/bin/env node
// Prints what /pdd-status shows: the checklist, the checklist with numbers (links), or what one number opens, and what
// /pdd-graph shows (graph, or graph flow for the flow chart), fitted to --width <n> when given.
import { installedPddKit, runPddKit } from "./pdd-kit.mjs";

const words = process.argv.slice(2);
const width = words.indexOf("--width") >= 0 ? ["--width", words[words.indexOf("--width") + 1] ?? ""] : [];
const [word] = words;
const args = /^\d+$/.test(word ?? "")
  ? ["tool", "progress", "open", word, ...width]
  : word === "graph"
    ? ["tool", "progress", "show", "--format", "graph", ...(words[1] === "flow" ? ["--drawing", "flow"] : []), ...width]
    : ["tool", "progress", "show", "--format", "checklist", ...(word === "links" ? ["--links"] : []), ...width];

try {
  const installed = installedPddKit();
  if (!installed) {
    process.stdout.write("PDD Kit can't show progress: pdd-kit isn't in an absolute folder on PATH.\n");
  } else {
    const result = runPddKit(installed, args, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", timeout: 20_000 });
    process.stdout.write(result.stdout?.trim() ? result.stdout : result.stderr?.trim() ? result.stderr : "PDD Kit can't show progress: pdd-kit printed nothing.\n");
  }
} catch (error) {
  process.stdout.write(`PDD Kit can't show progress: ${error instanceof Error ? error.message : String(error)}\n`);
}
