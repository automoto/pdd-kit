import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Named imports, so a name the core no longer exports stops this script before it runs, and tests/tools-gobra-smoke.test.ts fails.
import { gobraJarInstalled, gobraPin, gobraZ3Binary, gobraZ3Installed, gobraZ3Pin } from "../../../packages/core/src/backends/gobra-kit/pins.ts";
import { javaBinary, javaRuntimePin } from "../../../packages/core/src/backends/java-kit/pins.ts";

// See smoke.sh. Usage: node smoke.mjs <folder holding the zips> <the archives' platform key> <this runner's platform key>
const [dist, platform, host] = process.argv.slice(2);
const here = `${process.platform}-${process.arch}`;
if (!dist || !platform || !host) throw new Error("usage: node smoke.mjs <folder holding the zips> <archives' platform key> <runner's platform key>");
if (host !== here) throw new Error(`this runner is ${here}, not ${host}`);

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const installer = join(root, "packages/core/scripts/artifact-install.mjs");
const timeout = 15 * 60_000;

const home = realpathSync.native(mkdtempSync(join(tmpdir(), "pdd-kit-gobra-smoke-")));
const tools = join(home, ".pdd-kit", "tools");
let failed = false;
const check = (name, ok, detail) => {
  process.stdout.write(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}\n`);
  if (!ok) failed = true;
};

function environment(jre) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, PDD_KIT_TOOLS_HOME: tools, TMPDIR: join(home, "tmp"), JAVA_HOME: jre };
  delete env.JAVA_TOOL_OPTIONS;
  delete env.Z3_EXE;
  for (const name of Object.keys(env)) if (/^JAVA_HOME_/i.test(name)) delete env[name];
  const pathKey = Object.keys(env).find(name => name.toUpperCase() === "PATH") ?? "PATH";
  env[pathKey] = `${join(jre, "bin")}${delimiter}${env[pathKey] ?? ""}`;
  return env;
}

const timed = start => {
  const started = Date.now();
  const result = start();
  return { status: result.status, output: `${result.stdout ?? ""}${result.stderr ?? ""}`, error: result.error, seconds: (Date.now() - started) / 1000 };
};
const run = (argv, options) => timed(() => spawnSync(argv[0], argv.slice(1), { encoding: "utf8", timeout, ...options }));

function install(file, tool, version) {
  const zip = resolve(dist, file);
  const folder = join(tools, tool, version);
  mkdirSync(join(tools, tool), { recursive: true });
  const sha256 = createHash("sha256").update(readFileSync(zip)).digest("hex");
  const result = run([process.execPath, installer, pathToFileURL(zip).href, sha256, ".", folder], {});
  check(`install ${file}`, result.status === 0 && existsSync(folder), result.status === 0 ? `sha256 ${sha256}` : result.output.trim() || String(result.error));
  return folder;
}

mkdirSync(join(home, "tmp"), { recursive: true });
const gobra = install(`gobra-${gobraPin.version}.zip`, gobraPin.tool, gobraPin.version);
const z3Dir = install(`gobra-z3-${gobraZ3Pin.version}-${platform}.zip`, gobraZ3Pin.tool, gobraZ3Pin.version);
const jre = install(`temurin-jre-${javaRuntimePin.version}-${platform}.zip`, javaRuntimePin.tool, javaRuntimePin.version);

check("gobra installed(dir)", await gobraJarInstalled(gobra));
check("gobra-z3 installed(dir)", await gobraZ3Installed(z3Dir));

const env = environment(jre);
const java = javaBinary(jre);
const z3 = gobraZ3Binary(z3Dir);
const jar = join(gobra, "gobra.jar");

const javaVer = run([java, "-version"], { env });
check("bundled java -version", javaVer.status === 0 && javaVer.output.includes(javaRuntimePin.version), javaVer.output.split(/\r?\n/)[1]?.trim());
const z3Ver = run([z3, "--version"], { env });
check("bundled z3 --version", z3Ver.status === 0 && z3Ver.output.includes(gobraZ3Pin.version), z3Ver.output.trim());

const work = join(home, "proof");
const safeDir = join(work, "safe");
const badDir = join(work, "overflow");
const statsDir = join(work, "stats");
mkdirSync(safeDir, { recursive: true });
mkdirSync(badDir, { recursive: true });
mkdirSync(statsDir, { recursive: true });

writeFileSync(join(safeDir, "safe.go"), [
  "package safe",
  "",
  "//@ requires 0 <= lo && lo <= hi",
  "//@ ensures lo <= res && res <= hi",
  "func SafeMidpoint(lo, hi int) (res int) {",
  "\treturn lo + (hi-lo)/2",
  "}",
  "",
].join("\n"));

writeFileSync(join(badDir, "overflow.go"), [
  "package overflow",
  "",
  "//@ requires 0 <= lo && lo <= hi",
  "//@ ensures lo <= res && res <= hi",
  "func BadMidpoint(lo, hi int) (res int) {",
  "\treturn (lo + hi) / 2",
  "}",
  "",
].join("\n"));

const baseArgs = ["-Xss128m", "-Dfile.encoding=UTF-8", "-jar", jar, "--backend", "SILICON", "--z3Exe", z3, "--overflow", "--noassumeInjectivityOnInhale", "--checkConsistency"];
const proved = run([java, ...baseArgs, "--gobraDirectory", statsDir, "-i", join(safeDir, "safe.go")], { env, cwd: work });
const provedOk = proved.status === 0 && proved.output.includes("Gobra found 0 errors.") && existsSync(join(statsDir, "stats.json"));
check("Gobra proves SafeMidpoint", provedOk, `exit ${proved.status}, ${proved.seconds}s${provedOk ? "" : `\n${proved.output.slice(-3000)}`}`);

const refuted = run([java, ...baseArgs, "-i", join(badDir, "overflow.go")], { env, cwd: work });
const refutedOk = refuted.status !== 0 && refuted.output.includes("might cause integer overflow");
check("Gobra refutes overflowing BadMidpoint", refutedOk, `exit ${refuted.status}, ${refuted.seconds}s${refutedOk ? "" : `\n${refuted.output.slice(-3000)}`}`);

try {
  rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
} catch (error) {
  process.stdout.write(`left ${home} behind: ${error.message}\n`);
}
process.exit(failed ? 1 : 0);
