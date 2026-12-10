// A fake `lsc` for the LemmaScript backend's tests. It answers from lsc-fake.json in its working directory:
// { "version": "0.6.19", "files": { "<path relative to cwd>": { "report": {...}, "refuse": "<message>", "gen": { "<path>": "<content>" }, "info": {...}, "claims": {...}, "warn": { "extract|gen|claimcheck": "<message>" } } } }
// and logs each call's arguments to lsc-calls.log beside it. With "extractMillis", each extract takes that long and logs
// `ended extract <file>` when it ends.
import { appendFileSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const cwd = process.cwd();
const config = JSON.parse(readFileSync(join(cwd, "lsc-fake.json"), "utf8"));
const [command, ...rest] = process.argv.slice(2);
appendFileSync(join(cwd, "lsc-calls.log"), `${[command, ...rest].join(" ")}\n`);
const file = rest.find(argument => !argument.startsWith("--"));
// By real paths: the backend may name the file through a link to the project, such as macOS's /var for /private/var.
const real = path => { try { return realpathSync(path); } catch { return path; } };
const entry = file === undefined ? undefined : config.files?.[relative(real(cwd), real(resolve(cwd, file))).split("\\").join("/")];

if (command === "version") {
  console.log(config.version ?? "0.6.19");
} else if (command === "extract") {
  if (!entry?.report) {
    console.error(`ERROR: the fake lsc has no report for ${file}`);
    process.exit(1);
  }
  if (entry.warn?.extract) console.error(`WARNING: ${entry.warn.extract}`);
  // An extract that takes extractMillis, logged again when it ends, so a test sees which extracts ran at once.
  if (config.extractMillis) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, config.extractMillis);
  console.log(JSON.stringify(entry.report));
  if (config.extractMillis) appendFileSync(join(cwd, "lsc-calls.log"), `ended extract ${file}\n`);
} else if (command === "gen" && rest.includes("--backend=lean")) {
  if (entry?.refuse) {
    console.error(`ERROR: ${entry.refuse}`);
    process.exit(1);
  }
  // Like the real lsc, which warns on standard error and still exits 0.
  if (entry?.warn?.gen) console.error(`WARNING: ${entry.warn.gen}`);
  for (const [path, content] of Object.entries(entry?.gen ?? {})) {
    const absolute = resolve(cwd, path);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
    console.log(`Generated: ${absolute}`);
  }
} else if (command === "info" && rest.includes("--typed")) {
  // Like the real lsc's Typed IR summary: the unit's types, none unless the fixture names some.
  console.log(JSON.stringify(entry?.info ?? { schema: 1, typeDecls: [], functions: [] }));
} else if (command === "claimcheck" && rest.includes("--claims-only")) {
  // Like the real lsc, which forwards to lemmascript-claimcheck, whose file is its leading positional: a flag first is "no file".
  if (rest[0]?.startsWith("--")) {
    console.error("No file given and no LemmaScript-files.txt found.");
    process.exit(1);
  }
  if (entry?.warn?.claimcheck) console.error(`WARNING: ${entry.warn.claimcheck}`);
  console.log(JSON.stringify(entry?.claims ?? { domain: "unit", claims: [], gaps: [] }));
} else {
  console.error(`the fake lsc doesn't run: lsc ${[command, ...rest].join(" ")}`);
  process.exit(2);
}
