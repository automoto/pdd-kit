import { pinnedTools, temporary } from "../../../../../test/support/hermetic.ts";
import "../../../../../test/support/setup.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { parseTlcOutput } from "../../../tla/output.ts";
import { javaRuntimePin, tlaJar } from "../../../tla/pins.ts";
import { runTlc } from "../../../tla/tlc.ts";
import { lscHome } from "../../lsc-package.ts";
import { lscMorph, lscProgram, withSharedLscPrograms } from "../../mutations.ts";

const cases = Number(process.env.PDD_CASES ?? 100);
assert.ok(Number.isSafeInteger(cases) && cases >= 0);
const morph = lscMorph(lscHome({ PDD_KIT_TOOLS_HOME: pinnedTools }));
if (typeof morph === "string") throw Error(morph);
const projects = [];
for (const options of [{ strict: true }, { strict: false }, { strict: true, strictNullChecks: false }]) {
  const root = temporary("lsc-project-");
  const main = join(root, "main.ts");
  const extra = join(root, "extra.ts");
  await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { ...options, noLib: true, types: [] }, files: ["main.ts"] }));
  await writeFile(main, "export const n: number = null;\nexport function id(x) { return x; }\n");
  await writeFile(extra, "export const extra = 1;\n");
  projects.push({ main, extra });
}

const request = (project, strict = "inherit", nulls = "inherit", outside = false) => ({ project, strict, nulls, outside });
const loose = request(1, "off");
const checked = request(1, "off", "on");
const edges = [
  [loose, checked], [checked, loose], [request(2, "on"), request(2, "on", "off")],
  [request(1), request(1, "inherit", "on")], [request(1), request(2)], [request(1), request(3)],
  [request(1), request(1, "inherit", "inherit", true)],
];
const generated = Array.from({ length: cases }, (_, i) => {
  const bytes = createHash("sha256").update(`${process.env.PDD_SEED ?? "1"}:${i}`).digest();
  const mode = b => ["inherit", "on", "off"][b % 3];
  const draw = j => request(1 + bytes[j] % projects.length, mode(bytes[j + 1]), mode(bytes[j + 2]), bytes[j + 3] % 4 === 0);
  return [draw(0), draw(4)];
});

function read({ project, strict, nulls, outside }) {
  const { main, extra } = projects[project - 1];
  const options = {};
  if (strict !== "inherit") options.strict = strict === "on";
  if (nulls !== "inherit") options.strictNullChecks = nulls === "on";
  const program = lscProgram(morph, main, outside ? [extra] : [], options);
  const source = program.getSourceFile(main);
  assert.ok(source);
  const codes = program.getSemanticDiagnostics(source).map(d => d.code);
  return { program, codes, outside: program.getSourceFile(extra) !== undefined };
}

async function record(pair) {
  const independent = pair.map(read);
  const programs = [];
  const trace = [];
  function observe(scope, index) {
    const call = { scope, ...pair[index] };
    const { program, codes, outside } = read(call);
    assert.deepEqual(codes, independent[index].codes, JSON.stringify(call));
    assert.equal(outside, independent[index].outside, JSON.stringify(call));
    programs.push(program);
    const result = { implicitAny: codes.includes(7006), nullRejected: codes.includes(2322), outside };
    trace.push({ call, first: programs.indexOf(program) + 1, result });
  }
  await withSharedLscPrograms(async () => {
    observe(1, 0);
    await withSharedLscPrograms(async () => { observe(2, 0); observe(2, 1); });
    observe(1, 1);
    observe(1, 0);
  });
  return trace;
}

function tla(value) {
  if (Array.isArray(value)) return `<<${value.map(tla).join(", ")}>>`;
  if (typeof value === "object") return `[${Object.entries(value).map(([k, v]) => `${k} |-> ${tla(v)}`).join(", ")}]`;
  return typeof value === "string" ? JSON.stringify(value) : String(value).toUpperCase();
}
const traces = [];
for (const pair of [...edges, ...generated]) traces.push(await record(pair));
const cwd = temporary("lsc-programs-tlc-");
await copyFile(join(import.meta.dirname, "../SharedLscPrograms.tla"), join(cwd, "SharedLscPrograms.tla"));
await copyFile(join(import.meta.dirname, "TraceSharedLscPrograms.tla"), join(cwd, "TraceSharedLscPrograms.tla"));
const configText = "INIT Start\nNEXT Advance\nINVARIANT TraceAgrees\nCHECK_DEADLOCK TRUE\n";
await writeFile(join(cwd, "TraceSharedLscPrograms.cfg"), configText);
await writeFile(join(cwd, "Recorded.tla"), `---- MODULE Recorded ----\nTraces == <<\n${traces.map(tla).join(",\n")}\n>>\n====\n`);
const bin = join(pinnedTools, javaRuntimePin.tool, javaRuntimePin.version, "bin");
const env = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` };
const run = await runTlc("TraceSharedLscPrograms.tla", { cwd, signal: new AbortController().signal, env, jar: tlaJar(pinnedTools), timeoutMs: 60_000 });
const outcome = parseTlcOutput(run.output, { exitCode: run.exitCode, timedOut: run.timedOut, configText });
if (outcome.kind !== "pass") {
  console.error(run.output);
  process.exit(outcome.kind === "counterexample" ? 1 : 125);
}
assert.equal(outcome.distinct, traces.length * 6, "each trace must visit its initial state and five reads");
console.log(JSON.stringify({ cases, edge_cases: edges.length, disagreements: 0, replayed: traces.length, examples: [] }));
