import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";

import { leanAuditProgram, normalizeStatement, parseLeanAudit, runLeanAudit, type LeanAudit } from "../src/backends/lean-kit/audit.ts";
import { fakeElanHome } from "./support/lemmascript-project.ts";
import { programFile, writeStandIn } from "./support/stand-in.ts";

const fixture = (name: string) => readFile(new URL(`./fixtures/lean-audit/${name}`, import.meta.url), "utf8");
const captured = await fixture("audit-output.jsonl");
const capturedAudit = (stdout = captured): LeanAudit => {
  const parsed = parseLeanAudit(stdout, ["Probe"]);
  return { command: "lake env lean --run PddKitAudit.lean Probe", exit_code: 0, output: "", timed_out: false, ...parsed, ok: !parsed.problems.length };
};
const scratch = () => mkdtemp(join(tmpdir(), "pdd-kit-lean-audit-"));

test("audit output that is cut short, garbled, repeated or missing a module is a problem", () => {
  const lines = captured.trimEnd().split("\n");
  assert.deepEqual(parseLeanAudit(lines.slice(0, -1).join("\n"), ["Probe"]).problems, ["the audit didn't finish: its closing count is missing"]);
  assert.deepEqual(parseLeanAudit([...lines.slice(0, 5), ...lines.slice(6)].join("\n"), ["Probe"]).problems, ["the audit printed 35 constants but counted 36"]);
  assert.match(parseLeanAudit(["not json", ...lines].join("\n"), ["Probe"]).problems[0]!, /^line 1 isn't JSON/);
  assert.match(parseLeanAudit(['{"name":"x"}', ...lines].join("\n"), ["Probe"]).problems[0]!, /^line 1 isn't an audit record/);
  const repeated = parseLeanAudit([lines[3]!, ...lines.slice(0, -1), '{"constants":37}'].join("\n"), ["Probe"]).problems;
  assert.equal(repeated.length, 1);
  assert.match(repeated[0]!, /^the audit printed .+ twice$/);
  assert.deepEqual(parseLeanAudit(captured, ["Probe", "Mathlib"]).problems, ["Mathlib isn't one of this project's built modules, so the audit didn't read it"]);
  const states = (theorem: string, def: string) => JSON.stringify({ states: { theorem, def } });
  assert.deepEqual(parseLeanAudit([...lines.slice(0, -1), states("Probe.missing.spec", "Probe.missing.spec_triple"), lines.at(-1)!].join("\n"), ["Probe"]).problems, ["the audit says Probe.missing.spec states Probe.missing.spec_triple, but didn't print Probe.missing.spec"]);
  assert.match(parseLeanAudit([JSON.stringify({ states: { theorem: "a.spec", def: "a.spec_triple", why: "x" } }), ...lines].join("\n"), ["Probe"]).problems[0]!, /^line 1 isn't an audit record/, "a states line holds the theorem and the def, and nothing else");
  const twice = [...lines.slice(0, -1), states("Probe.x.spec", "Probe.x.spec_triple"), states("Probe.x.spec", "Probe.y.spec_triple"), lines.at(-1)!].join("\n");
  assert.match(parseLeanAudit(twice, ["Probe"]).problems.join("\n"), /isn't an audit record/, "a theorem states one def at most");
});

test("runLeanAudit reads the audit program's whole output and fails on a nonzero exit", async () => {
  const dir = await scratch();
  const bin = join(dir, "bin");
  await mkdir(bin);
  await writeFile(join(dir, "printed.txt"), captured);
  // A lake on PATH that isn't the pinned toolchain's, which the audit must pass over for the pinned toolchain's own.
  writeStandIn(join(bin, "lake"), `#!/bin/sh\necho "a lake on PATH" > ${JSON.stringify(join(dir, "args.txt"))}\nexit 1\n`);
  const options = { signal: AbortSignal.timeout(30_000), timeoutMs: 10_000, modules: ["Probe"] };
  const elanHome = await fakeElanHome(`#!/bin/sh\necho "$@" > ${JSON.stringify(join(dir, "args.txt"))}\ncat ${JSON.stringify(join(dir, "printed.txt"))}\nexit \${FAKE_EXIT:-0}\n`);
  await writeFile(join(dir, "lean-toolchain"), "leanprover/lean4:v4.30.0\n");
  const refused = await runLeanAudit(dir, { ...options, env: { ...process.env, ELAN_HOME: elanHome, PATH: `${bin}${delimiter}${process.env.PATH}` } });
  assert.equal(refused.ok, false);
  assert.match(refused.problems[0]!, /lean-toolchain names leanprover\/lean4:v4\.30\.0, not leanprover\/lean4:v4\.34\.0, the toolchain PDD Kit pins and checks, so elan didn't run and downloaded nothing/);
  assert.equal(await readFile(join(dir, "args.txt"), "utf8").catch(() => undefined), undefined, "lake never ran");
  await writeFile(join(dir, "lean-toolchain"), "leanprover/lean4:v4.34.0\n");
  const run = await runLeanAudit(dir, { ...options, env: { ...process.env, ELAN_HOME: elanHome, PATH: `${bin}${delimiter}${process.env.PATH}` } });
  assert.equal(run.ok, true, run.problems.join("\n"));
  assert.deepEqual(run.constants, capturedAudit().constants);
  assert.equal(run.output, "36 constants in Probe.Macros, Probe");
  // The pinned toolchain's own lean, by its absolute path: `lake env` puts the workspace's bin folders first on PATH.
  assert.equal((await readFile(join(dir, "args.txt"), "utf8")).trim(), `env ${join(elanHome, "toolchains", "leanprover--lean4---v4.34.0", "bin", programFile("lean"))} --run ${leanAuditProgram} Probe`);
  const failed = await runLeanAudit(dir, { ...options, env: { ...process.env, ELAN_HOME: elanHome, PATH: `${bin}${delimiter}${process.env.PATH}`, FAKE_EXIT: "1" } });
  assert.deepEqual([failed.ok, failed.problems], [false, ["the audit exited 1"]]);
});

test("a statement is compared without its comments or whitespace, and string literals and «quoted» names keep theirs", () => {
  assert.equal(normalizeStatement("theorem t  :\n  True -- note\n  := trivial /- block -/"), "theorem t : True := trivial");
  assert.equal(normalizeStatement('def s := "a   b"'), 'def s := "a   b"');
  assert.equal(normalizeStatement("def «a  b» := 1"), "def «a  b» := 1");
});
