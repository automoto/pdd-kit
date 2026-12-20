import { pinnedTools, temporary } from "../../../packages/core/test/support/hermetic.ts";
import "../../../packages/core/test/support/setup.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { parseTlcOutput } from "../../../packages/core/src/backends/tla/output.ts";
import { javaRuntimePin, tlaJar } from "../../../packages/core/src/backends/tla/pins.ts";
import { runTlc } from "../../../packages/core/src/backends/tla/tlc.ts";
import { record } from "./record.mjs";

function tla(value) {
  if (Array.isArray(value)) return `<<${value.map(tla).join(", ")}>>`;
  if (typeof value === "object") return `[${Object.entries(value).map(([key, item]) => `${key} |-> ${tla(item)}`).join(", ")}]`;
  return typeof value === "string" ? JSON.stringify(value) : String(value).toUpperCase();
}

export async function checkTraces(logs) {
  assert.ok(logs.length > 0);
  const traces = logs.map(log => ({ ...log, events: log.events.map(event => event.split(":")) }));
  const cwd = temporary("installer-replay-");
  const here = import.meta.dirname;
  for (const name of ["ReleaseInstall.tla", "ReleaseInstallSpec.tla", "MCReleaseInstall.tla"]) {
    await copyFile(join(here, "..", name), join(cwd, name));
  }
  const model = await readFile(join(cwd, "ReleaseInstall.tla"), "utf8");
  const source = await Promise.all(["install.sh", "install.ps1"].map(name => readFile(join(here, "../..", name), "utf8")));
  for (const [, line] of model.matchAll(/\\\* src: (.*)$/gm)) {
    assert.ok(source.some(script => script.includes(line)), `Missing installer operation: ${line}`);
  }
  const configText = await readFile(join(here, "TraceReleaseInstall.cfg"), "utf8");
  for (const file of ["TraceReleaseInstall.tla", "TraceReleaseInstall.cfg"]) await copyFile(join(here, file), join(cwd, file));
  await writeFile(join(cwd, "Recorded.tla"), `---- MODULE Recorded ----\nTraces == <<\n${traces.map(tla).join(",\n")}\n>>\n====\n`);
  const bin = join(pinnedTools, javaRuntimePin.tool, javaRuntimePin.version, "bin");
  const env = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` };
  const run = await runTlc("TraceReleaseInstall.tla", { cwd, env, signal: new AbortController().signal, jar: tlaJar(pinnedTools), timeoutMs: 90_000 });
  const result = parseTlcOutput(run.output, { exitCode: run.exitCode, timedOut: run.timedOut, configText });
  if (result.kind !== "pass") {
    console.error(run.output);
    process.exit(result.kind === "counterexample" ? 1 : 125);
  }
  assert.ok(result.distinct >= 2 * logs.length, "each invocation needs an initial and a terminal state");
  return result.distinct;
}

if (import.meta.main) {
  const cases = Number(process.env.PDD_CASES ?? 100);
  assert.ok(Number.isSafeInteger(cases) && cases >= 0);
  const paths = ["web", "api", "pin", "preview", "missing", "outage", "invalid"];
  const faults = ["ok", "runtime", "conflict", "unpack", "swap", "unlisted", "download", "digest", "bundle", "verify", "npm", "native", "cli", "setup"];
  const auth = ["none", "primary", "secondary", "stale"];
  const upgrade = { host: "bash", path: "web", auth: "none", fault: "ok", old: true, mode: "normal", verifier: "capable" };
  const edges = [
    ...faults.map(fault => ({ ...upgrade, fault })),
    ...paths.slice(1).map(path => ({ ...upgrade, path, auth: "stale", old: false })),
    { ...upgrade, fault: "conflict", old: false },
    { ...upgrade, verifier: "online", fault: "verify" },
    { ...upgrade, verifier: "absent" },
    { ...upgrade, mode: "dry", path: "api", auth: "secondary" },
    { ...upgrade, mode: "minimal", verifier: "old" },
    { ...upgrade, path: "missing", auth: "primary" },
    { ...upgrade, path: "api", auth: "secondary", fault: "cli" },
    { ...upgrade, path: "pin", auth: "primary", fault: "verify" },
  ];
  const generated = Array.from({ length: cases }, (_, index) => {
    const bytes = createHash("sha256").update(`${process.env.PDD_SEED ?? "1"}:${index}`).digest();
    return { ...upgrade, path: paths[bytes[0] % paths.length], auth: auth[bytes[1] % auth.length],
      fault: faults[bytes[2] % faults.length], old: bytes[3] % 2 === 0,
      mode: ["normal", "minimal", "dry"][bytes[4] % 3], verifier: ["capable", "old", "online", "absent"][bytes[5] % 4] };
  });
  const logs = [...edges, ...generated].map(record);
  await checkTraces(logs);
  console.log(JSON.stringify({ cases, edge_cases: edges.length, replayed: logs.length, disagreements: 0, examples: [] }));
}
