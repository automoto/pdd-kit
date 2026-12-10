import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import { cacheModules, unitLeanFiles } from "../.github/scripts/mathlib-modules.ts";
import { home, temporary } from "../packages/core/test/support/hermetic.ts";

const files: Record<string, string> = {
  "packages/core/src/path-rules.types.lean": "import LemmaScript\n",
  "packages/core/src/path-rules.def.lean": "import «path-rules.types»\nimport Mathlib.Tactic.IntervalCases\n",
  "packages/core/src/path-rules.proof.lean": "import «path-rules.def»\n-- import Mathlib.Tactic\n",
  "packages/core/src/notes.lean": "import Mathlib.Order.Basic\n",
  ".github/pdd-kit/PddKitAudit.lean": "import Lean\n",
  ".pdd-kit/vendor/LemmaScript/LemmaScript.lean": "import Velvet\nimport Mathlib.Tactic.NormNum\nimport LemmaScript.Range\n",
  ".pdd-kit/vendor/LemmaScript/LemmaScript/Range.lean": "import Std\nimport Batteries.Data.List\n",
  ".pdd-kit/vendor/velvet/Velvet.lean": "import Velvet.Core\n",
  ".pdd-kit/vendor/velvet/Velvet/Core.lean": "import Mathlib.Tactic.NormNum\nimport Plausible\n",
  ".pdd-kit/vendor/velvet/CaseStudies/Big.lean": "import Mathlib.Tactic\n",
};
const read = (path: string) => files[path]!;
const pool = Object.keys(files);

test("the units' Lean files are each committed unit's types, def, spec and proof files", () => {
  assert.deepEqual(unitLeanFiles(pool), ["packages/core/src/path-rules.types.lean", "packages/core/src/path-rules.def.lean", "packages/core/src/path-rules.proof.lean"]);
});

test("the fetch takes each cached package's module the units import, directly or through LemmaScript and Velvet, never one only an unimported file names", () => {
  assert.deepEqual(cacheModules(pool, read, [...unitLeanFiles(pool), ".github/pdd-kit/PddKitAudit.lean"]), ["Batteries.Data.List", "Mathlib.Tactic.IntervalCases", "Mathlib.Tactic.NormNum", "Plausible"]);
});

test("an import that leads to no file, a header that can't be read, or a cached module whose name the cache CLI could read as anything else fetches every file of Mathlib's cache", () => {
  const withCore = (core: string) => cacheModules(pool, path => (path.endsWith("Velvet/Core.lean") ? core : read(path)), unitLeanFiles(pool));
  assert.match(cacheModules(pool, path => (path.endsWith("path-rules.def.lean") ? "import «path-rules.types»\nimport Missing.Module\n" : read(path)), unitLeanFiles(pool)) as string, /imports Missing\.Module, which no file here holds/);
  assert.match(withCore("import\tPlausible\n") as string, /Velvet\/Core\.lean's header can't be read/);
  for (const name of ["Mathlib.«Tactic NormNum»", "Mathlib.«*»", "Mathlib.«--repo=elsewhere/mathlib4»", "Mathlib.«Data/List»", "Mathlib.«a.b»", "Mathlib.Data.lean", "Mathlib.Data.Find?", "Mathlib.«α»"]) {
    assert.match(withCore(`import ${name}\n`) as string, /which the cache CLI can't be given as one module name/, name);
  }
});

type Workflow = { jobs: Record<string, { steps: { name?: string; run?: string }[] }> };

/**
 * What the workflow's Mathlib fetch step hands `lake`, each run's arguments in order, and how the step ends: with
 * mathlib-modules.ts printing `printed` (failing when undefined), and `lake` failing its first `failures` runs.
 * `timeout` and `sleep` stand in, so the step's own retries run at once.
 */
function fetchStep(printed: string | undefined, failures: number): { runs: string[][]; status: number | null } {
  const workflow = load(readFileSync(join(import.meta.dirname, "..", ".github", "workflows", "test.yml"), "utf8")) as Workflow;
  const step = workflow.jobs["proofs-lemmascript"]!.steps.find(entry => entry.name === "Fetch Mathlib's prebuilt files");
  assert.ok(step?.run, "test.yml has the Mathlib fetch step");
  const root = temporary("pdd-kit-fetch-");
  const cwd = join(root, ".pdd-kit", "vendor", "LemmaScript");
  const bin = join(root, "bin");
  for (const folder of [cwd, bin, join(root, ".github", "scripts"), join(root, "runner-temp")]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(root, ".github", "scripts", "mathlib-modules.ts"), printed === undefined ? "process.stdout.write(\"Mathlib.Partial\\n\");\nprocess.exitCode = 1;\n" : `process.stdout.write(${JSON.stringify(printed)});\n`);
  const tools: Record<string, string> = {
    lake: `#!/bin/sh\nfor argument in "$@"; do printf '%s\\037' "$argument"; done >> "${root}/runs"\nprintf '\\036' >> "${root}/runs"\nruns=$(tr -cd '\\036' < "${root}/runs" | wc -c)\n[ "$runs" -gt ${failures} ]\n`,
    timeout: "#!/bin/sh\nshift 2\nexec \"$@\"\n",
    sleep: "#!/bin/sh\nexit 0\n",
  };
  for (const [name, text] of Object.entries(tools)) {
    writeFileSync(join(bin, name), text);
    chmodSync(join(bin, name), 0o755);
  }
  const ran = spawnSync("bash", ["--noprofile", "--norc", "-e", "-o", "pipefail", "-c", step.run], {
    cwd,
    encoding: "utf8",
    env: { PATH: [bin, dirname(process.execPath), "/usr/bin", "/bin"].join(":"), HOME: home(), RUNNER_TEMP: join(root, "runner-temp") },
  });
  let recorded = "";
  try { recorded = readFileSync(join(root, "runs"), "utf8"); } catch { recorded = ""; }
  const runs = recorded.split("\x1e").slice(0, -1).map(run => run.split("\x1f").slice(0, -1));
  return { runs, status: ran.status };
}

const linux = process.platform === "linux" ? false : "the fetch steps run in Linux runners' Bash, whose mapfile macOS's Bash 3.2 lacks";

test("the fetch step hands the cache CLI each printed module name as one argument, never split or globbed", { skip: linux }, () => {
  assert.deepEqual(fetchStep("Mathlib.Tactic.NormNum\nMathlib.Data with space *\n", 0), { runs: [["exe", "cache", "get", "Mathlib.Tactic.NormNum", "Mathlib.Data with space *"]], status: 0 });
});

test("the fetch step takes every file when mathlib-modules.ts prints nothing or fails, whatever it printed first", { skip: linux }, () => {
  assert.deepEqual(fetchStep("", 0), { runs: [["exe", "cache", "get"]], status: 0 });
  assert.deepEqual(fetchStep(undefined, 0), { runs: [["exe", "cache", "get"]], status: 0 });
});

test("a failed fetch goes again with get!, then once more for every file, and the step fails after the third", { skip: linux }, () => {
  assert.deepEqual(fetchStep("Mathlib.Tactic.NormNum\n", 2), { runs: [["exe", "cache", "get", "Mathlib.Tactic.NormNum"], ["exe", "cache", "get!", "Mathlib.Tactic.NormNum"], ["exe", "cache", "get!"]], status: 0 });
  assert.equal(fetchStep("Mathlib.Tactic.NormNum\n", 3).status, 1);
});
