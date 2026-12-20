import { readFileSync } from "node:fs";

const { engines } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
const running = process.versions.node.split(".").map(Number);
const supported = engines.node.split(" || ").map(range => {
  const match = /^(\^|>=)([1-9]\d*)\.(\d+)\.(\d+)$/.exec(range);
  if (!match) throw new Error(`Unsupported engines.node range: ${range}`);
  const [major, minor, patch] = match.slice(2).map(Number);
  if (running[0] !== major) return match[1] === ">=" && running[0] > major;
  return running[1] > minor || (running[1] === minor && running[2] >= patch);
});
if (!supported.includes(true)) throw new Error(`Node.js ${process.versions.node} does not meet engines.node ${engines.node}`);
console.log(`Node.js ${process.versions.node} meets engines.node ${engines.node}`);
