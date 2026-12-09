// A fake `lake`: `--version`, which names the lean-toolchain of its working directory as elan would pick it, `build` (which fails with the text of fake-lake-fail.txt in its working directory when that exists), and the audit program, which answers with fake-audit.jsonl and counts its records, not its `states` lines.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const cwd = process.cwd();
const [command, ...rest] = process.argv.slice(2);
if (command === "--version") {
  const toolchain = existsSync(join(cwd, "lean-toolchain")) ? readFileSync(join(cwd, "lean-toolchain"), "utf8").trim() : "elan's default";
  console.log(`Lake version 5.0.0 (the fake, for ${toolchain})`);
} else if (command === "build") {
  if (existsSync(join(cwd, "fake-lake-fail.txt"))) {
    process.stderr.write(readFileSync(join(cwd, "fake-lake-fail.txt"), "utf8"));
    process.exit(1);
  }
  process.stdout.write(rest.length ? `Built ${rest.join(", ")}\n` : "Build completed successfully.\n");
} else if (command === "env" && /(^|[\\/])lean(\.exe)?$/.test(rest[0] ?? "") && rest[1] === "--run" && rest[2]?.endsWith("PddKitAudit.lean")) {
  const modules = rest.slice(3).filter(argument => !argument.startsWith("--"));
  const constants = readFileSync(join(cwd, "fake-audit.jsonl"), "utf8").split("\n").filter(Boolean);
  const counted = constants.filter(line => !Object.hasOwn(JSON.parse(line), "states")).length;
  process.stdout.write([...modules.map(module => JSON.stringify({ module })), ...constants, JSON.stringify({ constants: counted })].map(line => `${line}\n`).join(""));
} else {
  process.stderr.write(`the fake lake doesn't run: lake ${[command, ...rest].join(" ")}\n`);
  process.exit(2);
}
