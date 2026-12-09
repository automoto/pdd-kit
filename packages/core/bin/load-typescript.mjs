import { readFileSync } from "node:fs";

// pdd-kit runs on the Node.js its package.json's engines names, or older ones fail on a module they lack: say which.
const required = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).engines.node.replace(/^>=/, "");
const [running, needed] = [process.versions.node, required].map(version => version.split(".").map(Number));
const older = running.findIndex((part, index) => part !== needed[index]);
if (older !== -1 && running[older] < needed[older]) {
  process.stderr.write(`pdd-kit needs Node.js ${required} or later, but runs on Node.js ${process.versions.node} (${process.execPath}). Install Node.js ${required} or later and put it first on the PATH.\n`);
  process.exit(1);
}

// The pdd-kit command keeps its output its own: Node's one warning that stripping types is experimental isn't for its user.
const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
  const text = typeof warning === "string" ? warning : warning?.message ?? "";
  if (text.includes("stripTypeScriptTypes")) return;
  return emitWarning.call(process, warning, ...rest);
};

await import("../register-typescript.mjs");
