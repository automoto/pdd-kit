import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Named imports, so a name the core no longer exports stops this script before it runs, and the test that runs it with
// no arguments fails: tests/tools-tla-smoke.test.ts.
import { programAt, spawnProgramSync } from "../../../packages/core/src/program-launch.ts";
import { apalacheBinary, apalachePin, apalacheTool, javaRuntimePin, tlaToolsPin, tlaToolsTool } from "../../../packages/core/src/backends/tla/pins.ts";
import { tlaReady } from "../../../packages/core/src/backends/tla/tlc.ts";

// See smoke.sh. Usage: node smoke.mjs <folder holding the zips> <the archives' platform key> <this runner's platform key>
const [dist, platform, host] = process.argv.slice(2);
const here = `${process.platform}-${process.arch}`;
if (!dist || !platform || !host) throw new Error("usage: node smoke.mjs <folder holding the zips> <archives' platform key> <runner's platform key>");
if (host !== here) throw new Error(`this runner is ${here}, not ${host}`);

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const installer = join(root, "packages/core/scripts/artifact-install.mjs");
const windows = process.platform === "win32";
const timeout = 15 * 60_000;

const home = realpathSync.native(mkdtempSync(join(tmpdir(), "pdd-kit-tla-smoke-")));
const tools = join(home, ".pdd-kit", "tools");
const results = [];
let failed = false;
const check = (name, ok, detail) => {
  results.push({ name, ok, detail });
  process.stdout.write(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}\n`);
  if (!ok) failed = true;
};

/** The environment of every command: the temporary HOME, the tools folder, and `jre` first on PATH as JAVA_HOME. */
function environment(jre) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, PDD_KIT_TOOLS_HOME: tools, TMPDIR: join(home, "tmp"), JAVA_HOME: jre };
  delete env.JAVA_TOOL_OPTIONS;
  for (const name of Object.keys(env)) if (/^JAVA_HOME_/i.test(name)) delete env[name];
  const pathKey = Object.keys(env).find(name => name.toUpperCase() === "PATH") ?? "PATH";
  env[pathKey] = `${join(jre, "bin")}${delimiter}${env[pathKey] ?? ""}`;
  return env;
}

/** What a start gave: its exit status, its output and error, and how long it ran. */
const timed = start => {
  const started = Date.now();
  const result = start();
  return { status: result.status, output: `${result.stdout ?? ""}${result.stderr ?? ""}`, error: result.error, seconds: (Date.now() - started) / 1000 };
};
const run = (argv, options) => timed(() => spawnSync(argv[0], argv.slice(1), { encoding: "utf8", timeout, ...options }));

/** Installs `file` from `dist` as `tool` at `version` with pdd-kit's own installer, as the core does; returns its folder. */
function install(file, tool, version) {
  const zip = resolve(dist, file);
  const folder = join(tools, tool, version);
  // The installer makes only the tool's own folder, as the core does after making its parent.
  mkdirSync(join(tools, tool), { recursive: true });
  const sha256 = createHash("sha256").update(readFileSync(zip)).digest("hex");
  const result = run([process.execPath, installer, pathToFileURL(zip).href, sha256, ".", folder], {});
  check(`install ${file}`, result.status === 0 && existsSync(folder), result.status === 0 ? `sha256 ${sha256}` : result.output.trim() || String(result.error));
  return folder;
}

mkdirSync(join(home, "tmp"), { recursive: true });
const jrePin = javaRuntimePin;
const tla = install(`tla2tools-${tlaToolsPin.version}.zip`, tlaToolsPin.tool, tlaToolsPin.version);
const apalache = install(`apalache-${apalachePin.version}.zip`, apalachePin.tool, apalachePin.version);
const jre = install(`temurin-jre-${jrePin.version}-${platform}.zip`, jrePin.tool, jrePin.version);
const signal = AbortSignal.timeout(timeout);
check("tla2tools installed(dir)", await tlaToolsTool().installed(tla, signal));
check("apalache installed(dir)", await apalacheTool().installed(apalache, signal));
const release = existsSync(join(jre, "release")) ? readFileSync(join(jre, "release"), "utf8") : "";
check("temurin-jre release file", release.includes(`JAVA_RUNTIME_VERSION="${jrePin.version}`) && release.includes('IMAGE_TYPE="JRE"'), /JAVA_RUNTIME_VERSION=.*/.exec(release)?.[0]);

const env = environment(jre);
const java = join(jre, "bin", windows ? "java.exe" : "java");
const version = run([java, "-version"], { env });
check("bundled java -version", version.status === 0 && version.output.includes(jrePin.version), version.output.split(/\r?\n/)[1]?.trim());
// The first java on the commands' PATH, as a shell finds it: looked up here, with no shell to start.
const pathKey = Object.keys(env).find(name => name.toUpperCase() === "PATH") ?? "PATH";
const found = (env[pathKey] ?? "").split(delimiter).filter(Boolean).map(folder => join(folder, windows ? "java.exe" : "java")).find(file => existsSync(file)) ?? "";
const real = path => { try { return realpathSync.native(path); } catch { return resolve(path); } };
check("java on PATH is the bundled one", real(found) === real(java), found);

// The backend's own ready check: the pinned TLC on a three-state spec, with java from PATH.
const ready = run(tlaReady.argv, { env, cwd: home });
check("tlaReady (TLC, the backend's smoke spec)", ready.status === 0 && ready.output.includes("Model checking completed. No error has been found."), `${ready.seconds}s`);

const work = join(home, "proof");
mkdirSync(work, { recursive: true });
writeFileSync(join(work, "Smoke.tla"), "---- MODULE Smoke ----\nEXTENDS Naturals\nVARIABLE\n  \\* @type: Int;\n  x\nInit == x = 0\nNext == x < 2 /\\ x' = x + 1\nBounded == x <= 2\nSmall == x < 2\n====\n");
writeFileSync(join(work, "Small.cfg"), "INIT Init\nNEXT Next\nINVARIANT Small\nCHECK_DEADLOCK FALSE\n");
const violated = run([java, "-XX:+UseParallelGC", "-cp", join(tla, "tla2tools.jar"), "tlc2.TLC", "-cleanup", "-metadir", join(work, "states"), "-config", "Small.cfg", "Smoke.tla"], { env, cwd: work });
check("TLC finds the violated invariant", violated.status !== 0 && violated.output.includes("Invariant Small is violated"), `exit ${violated.status}, ${violated.seconds}s`);

// apalache-mc starts as the backend starts it, through pdd-kit's door, which runs apalache-mc.bat through cmd.exe on Windows.
const apalacheMc = programAt(apalacheBinary(apalache));
for (const [invariant, status, outcome] of [["Bounded", 0, "The outcome is: NoError"], ["Small", 12, "The outcome is: Error"]]) {
  const args = ["check", "--no-deadlock", "--init=Init", "--next=Next", `--inv=${invariant}`, "--length=2", "Smoke.tla"];
  const result = timed(() => spawnProgramSync(apalacheMc, args, { encoding: "utf8", timeout, env, cwd: work }));
  check(`Apalache --inv=${invariant}`, result.status === status && result.output.includes(outcome), `exit ${result.status}, ${result.seconds}s${result.status === status ? "" : `\n${result.output.slice(-3000)}`}`);
}

try {
  rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
} catch (error) {
  // A JVM that just exited can still hold a file open on Windows for a moment; a temporary folder left behind is no failure.
  process.stdout.write(`left ${home} behind: ${error.message}\n`);
}
process.exit(failed ? 1 : 0);
