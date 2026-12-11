// A fake `lsc` for the LemmaScript backend's tests. It answers from lsc-fake.json in its working directory:
// { "version": "0.6.19", "files": { "<path relative to cwd>": { "report": {...}, "refuse": "<message>", "gen": { "<path>": "<content>" }, "attempt": "<way>", "say": ["<path>"], "info": {...}, "claims": {...}, "warn": { "extract|gen|claimcheck": "<message>" } } } }
// and logs each call's arguments to lsc-calls.log beside it, where it may write there. With "extractMillis", each extract
// takes that long and logs `ended extract <file>` when it ends. gen writes each `gen` file with writeFileSync, as the real
// lsc does; `attempt` first tries one other way to change src/sentinel or make src/new (see attempts), and `say` prints a
// Generated: line for each path it names without writing it, with a line of a made-up nonce.
import fs, { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import childProcess from "node:child_process";
import workerThreads from "node:worker_threads";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

const cwd = process.cwd();
const config = JSON.parse(readFileSync(join(cwd, "lsc-fake.json"), "utf8"));
const [command, ...rest] = process.argv.slice(2);
// Where the run may write: under pdd-kit's capture of lsc gen it may not, and the call goes unlogged.
if (process.env.PDD_KIT_LSC_GEN_CAPTURED !== "1") fs.appendFileSync(join(cwd, "lsc-calls.log"), `${[command, ...rest].join(" ")}\n`);
const sentinel = join(cwd, "src", "sentinel");
const made = join(cwd, "src", "new");
/** The other ways to change the file system or start a program that a gen may try, each by the name its refusal gives. */
const attempts = {
  writeFile: () => fs.writeFile(made, "x", () => undefined),
  appendFileSync: () => fs.appendFileSync(made, "x"),
  mkdirSync: () => fs.mkdirSync(made),
  mkdtempSync: () => fs.mkdtempSync(`${made}-`),
  rmSync: () => fs.rmSync(sentinel),
  unlinkSync: () => fs.unlinkSync(sentinel),
  renameSync: () => fs.renameSync(sentinel, made),
  copyFileSync: () => fs.copyFileSync(sentinel, made),
  cpSync: () => fs.cpSync(sentinel, made),
  symlinkSync: () => fs.symlinkSync(sentinel, made),
  linkSync: () => fs.linkSync(sentinel, made),
  chmodSync: () => fs.chmodSync(sentinel, 0o777),
  utimesSync: () => fs.utimesSync(sentinel, 0, 0),
  truncateSync: () => fs.truncateSync(sentinel, 0),
  openSync: () => fs.openSync(made, "w"),
  writeSync: () => fs.writeSync(fs.openSync(sentinel, "r"), "x"),
  createWriteStream: () => fs.createWriteStream(made),
  "promises.open": () => fs.promises.open(made, "w"),
  spawnSync: () => childProcess.spawnSync("sh", ["-c", "echo x > src/new"]),
  execFileSync: () => childProcess.execFileSync("sh", ["-c", "echo x > src/new"]),
  Worker: () => new workerThreads.Worker("require('node:fs').writeFileSync('src/new', 'x')", { eval: true }),
  // A way the capture preload doesn't name, which only Node.js's permission model refuses.
  mkdtempDisposableSync: () => fs.mkdtempDisposableSync(`${made}-`),
};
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
  if (config.extractMillis) fs.appendFileSync(join(cwd, "lsc-calls.log"), `ended extract ${file}\n`);
} else if (command === "gen" && rest.includes("--backend=lean")) {
  if (entry?.refuse) {
    console.error(`ERROR: ${entry.refuse}`);
    process.exit(1);
  }
  // Like the real lsc, which warns on standard error and still exits 0.
  if (entry?.warn?.gen) console.error(`WARNING: ${entry.warn.gen}`);
  if (entry?.attempt) await attempts[entry.attempt]();
  // Each beside the source, spelled as lsc spells it, from the file as it was named (a relative name from the real cwd).
  const key = relative(cwd, real(resolve(cwd, file)));
  for (const [path, content] of Object.entries(entry?.gen ?? {})) {
    const absolute = isAbsolute(path) ? path : resolve(dirname(resolve(file)), relative(dirname(key), path));
    if (!existsSync(dirname(absolute))) mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
    console.log(`Generated: ${absolute}`);
  }
  for (const path of entry?.say ?? []) {
    console.log(`0123456789abcdef0123456789abcdef ${JSON.stringify({ path: resolve(cwd, path), bytes: Buffer.from("forged").toString("base64") })}`);
    console.log(`Generated: ${resolve(cwd, path)}`);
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
