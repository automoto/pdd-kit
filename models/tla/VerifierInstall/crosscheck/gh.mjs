import assert from "node:assert/strict";
import { appendFileSync, copyFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const home = process.env.PDD_KIT_TOOLS_HOME;
const { world, tag, files } = JSON.parse(readFileSync(join(home, "fixture.json"), "utf8"));
const args = process.argv.slice(2);
if (args[0] === "auth") {
  assert.deepEqual(args, ["auth", "status", "--hostname", "github.com", "--active"]);
  process.exit(world.mode === "signed" ? 0 : 1);
}
const file = args[5];
const destination = args[7];
assert.deepEqual(args, ["release", "download", "-R", "github.com/githubnext/pdd-kit", "-p", file, "-O", destination, "--", tag]);
const part = files.indexOf(file) + 1;
assert.ok(part > 0);
const fault = part === world.at ? world.fault : "ok";
const reply = ["denied", "noFile", "failed"].includes(fault) ? fault : "downloaded";
appendFileSync(join(home, "requests"), JSON.stringify({ repository: args[3], part, reply }) + "\n");
// Even a refused transfer can leave matching bytes on disk; only a successful download counts.
if (reply === "downloaded" || reply === "denied") copyFileSync(join(home, file), destination);
if (reply === "denied" || reply === "failed") process.exitCode = 1;
