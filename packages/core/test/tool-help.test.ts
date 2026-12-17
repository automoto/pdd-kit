import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { registry } from "../src/backends/registry.ts";
import { usage } from "../src/cli.ts";
import { describeTlcOutcome } from "../src/backends/tla/output.ts";
import { runTool, toolUsage } from "../src/backends/tool-cli.ts";
import { differentialReport, mutationReport, qualityFiles, writeQualityFiles } from "./support/spec-quality.ts";

const signal = () => new AbortController().signal;
const packageRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repoRoot = dirname(dirname(packageRoot));
const cliBin = join(packageRoot, "bin", "pdd-kit.mjs");

async function helpFor(backendId: string | undefined, name: string | undefined, args: readonly string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runTool(
    backendId,
    name,
    args,
    { out: text => void out.push(text), err: text => void err.push(text) },
    signal(),
    registry,
  );
  return { code, out: out.join(""), err: err.join("") };
}

function runCli(args: readonly string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise(done => {
    execFile(process.execPath, [cliBin, ...args], { cwd: repoRoot, timeout: 30_000 }, (error, stdout, stderr) => {
      done({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr });
    });
  });
}

function hasIndivisibleLongToken(line: string): boolean {
  return line.trim().split(/\s+/).some(token => token.length > 96);
}

function extractOptionFlags(text: string): Set<string> {
  const optionsStart = text.indexOf("\nOptions:\n");
  const exitStart = text.indexOf("\nExit codes:\n");
  assert.ok(optionsStart >= 0 && exitStart > optionsStart, "Options section must precede Exit codes");
  const block = text.slice(optionsStart + "\nOptions:\n".length, exitStart);
  const flags = new Set<string>();
  for (const line of block.split("\n")) {
    const match = /^  (?:-[a-z], )?(--[a-z0-9-]+)/.exec(line);
    if (match?.[1]) flags.add(match[1]);
  }
  return flags;
}

function assertA6Layout(label: string, text: string, expectedUsagePrefix: string) {
  const lines = text.split("\n");
  const summary = lines[0] ?? "";
  assert.ok(summary.length > 0 && summary.length <= 100, `${label}: first line must be a concise one-line summary <= 100 chars (got ${summary.length})`);
  assert.ok(summary.endsWith("."), `${label}: summary must end with a period: ${JSON.stringify(summary)}`);
  assert.ok(!summary.startsWith("Usage:"), `${label}: summary must come before Usage:`);
  assert.equal(lines[1], "", `${label}: blank line after summary`);
  assert.equal(lines[2], "Usage:", `${label}: Usage: section immediately follows summary`);
  assert.ok((lines[3] ?? "").startsWith(`  ${expectedUsagePrefix}`), `${label}: usage line must start with "  ${expectedUsagePrefix}", got ${JSON.stringify(lines[3])}`);

  const requiredSections = ["\nUsage:\n", "\nOptions:\n", "\nExit codes:\n", "\nExample:\n", "\nExpected output:\n"];
  let cursor = -1;
  for (const heading of requiredSections) {
    const at = text.indexOf(heading);
    assert.ok(at > cursor, `${label}: missing or out-of-order section ${JSON.stringify(heading.trim())}`);
    cursor = at;
  }

  for (const [index, line] of lines.entries()) {
    assert.ok(
      line.length <= 100 || hasIndivisibleLongToken(line),
      `${label}: line ${index + 1} exceeds 100 columns (${line.length}): ${JSON.stringify(line)}`,
    );
  }

  const optionFlags = extractOptionFlags(text);
  assert.ok(optionFlags.has("--help"), `${label}: Options terms must include --help`);
}

test("every pdd-kit tool command and every backend tool renders the uniform A6 help layout within 100 columns without running side effects", async () => {
  const overview = await helpFor("--help", undefined, []);
  assert.equal(overview.code, 0);
  assert.equal(overview.err, "");
  assertA6Layout("pdd-kit tool --help", overview.out, "pdd-kit tool ");
  assert.equal(overview.out, toolUsage());

  const topLevel: [string, string | undefined, readonly string[], string][] = [
    ["backend", "--help", [], "pdd-kit tool backend "],
    ["lean", "--help", [], "pdd-kit tool lean install"],
    ["lean", "install", ["--help"], "pdd-kit tool lean install"],
    ["backend", "-h", [], "pdd-kit tool backend "],
    ["plan", "--help", [], "pdd-kit tool plan check "],
    ["plan", "check", ["--help"], "pdd-kit tool plan check "],
    ["plan", "check", ["-h"], "pdd-kit tool plan check "],
    ["plan", "check", ["--repo", "--help"], "pdd-kit tool plan check "],
    ["plan", "check", ["--help", "--unknown"], "pdd-kit tool plan check "],
    ["env", "--help", [], "pdd-kit tool env "],
    ["env", undefined, ["--shell", "--help"], "pdd-kit tool env "],
    ["progress", "--help", [], "pdd-kit tool progress "],
    ["progress", undefined, [], "pdd-kit tool progress "],
    ["progress", "record", ["--help"], "pdd-kit tool progress record "],
    ["progress", "record", ["--try", "--help"], "pdd-kit tool progress record "],
    ["progress", "plans", ["-h"], "pdd-kit tool progress plans "],
    ["progress", "show", ["--help"], "pdd-kit tool progress show "],
    ["progress", "status-line", ["--help"], "pdd-kit tool progress status-line "],
    ["progress", "hook", ["-h"], "pdd-kit tool progress hook "],
  ];
  for (const [cmd, name, args, prefix] of topLevel) {
    const result = await helpFor(cmd, name, args);
    assert.equal(result.code, 0, `${cmd} ${name ?? ""} ${args.join(" ")}`);
    assert.equal(result.err, "", `${cmd} ${name ?? ""} ${args.join(" ")} writes no stderr`);
    assertA6Layout(`pdd-kit tool ${cmd} ${name ?? ""} ${args.join(" ")}`.trim(), result.out, prefix);
  }

  for (const backend of registry) {
    const backendHelp = await helpFor(backend.id, "--help", []);
    assert.equal(backendHelp.code, 0);
    assert.equal(backendHelp.err, "");
    assertA6Layout(`pdd-kit tool ${backend.id} --help`, backendHelp.out, `pdd-kit tool ${backend.id} <tool>`);

    const knowledgeHelp = await helpFor(backend.id, "knowledge", ["--help"]);
    assert.equal(knowledgeHelp.code, 0);
    assert.equal(knowledgeHelp.err, "");
    assertA6Layout(`pdd-kit tool ${backend.id} knowledge --help`, knowledgeHelp.out, `pdd-kit tool ${backend.id} knowledge `);

    const readyHelp = await helpFor(backend.id, "ready", ["--help"]);
    assert.equal(readyHelp.code, 0);
    assert.equal(readyHelp.err, "");
    assertA6Layout(`pdd-kit tool ${backend.id} ready --help`, readyHelp.out, `pdd-kit tool ${backend.id} ready`);

    for (const [toolName, tool] of Object.entries(backend.tools)) {
      assert.ok(tool.help !== undefined, `${backend.id} ${toolName} must define structured ToolHelp`);
      assert.ok(!tool.describe.includes("\n") && tool.describe.length <= 100, `${backend.id} ${toolName} describe must be one line <= 100 chars`);
      for (const flag of ["--help", "-h"]) {
        const result = await helpFor(backend.id, toolName, [flag]);
        assert.equal(result.code, 0, `${backend.id} ${toolName} ${flag}`);
        assert.equal(result.err, "", `${backend.id} ${toolName} ${flag} writes no stderr`);
        assertA6Layout(`pdd-kit tool ${backend.id} ${toolName} ${flag}`, result.out, `pdd-kit tool ${backend.id} ${toolName}`);
      }
    }
  }
});

test("every tool's --help Options column lists every option term parsed by its implementation", async () => {
  const expectedFlags: [string, string | undefined, readonly string[], readonly string[]][] = [
    ["backend", "--help", [], ["--name", "--language", "--subject", "--backend", "--root"]],
    ["plan", "check", ["--help"], ["--repo"]],
    ["progress", "record", ["--help"], ["--setup", "--quick", "--try", "--backend", "--note", "--project"]],
    ["progress", "plans", ["--help"], ["--project"]],
    ["progress", "show", ["--help"], ["--format", "--width", "--project"]],
    ["verus", "report", ["--help"], ["--crate"]],
    ["verus", "trust", ["--help"], ["--crate", "--files", "--expect"]],
    ["verus", "build", ["--help"], ["--crate"]],
    ["verus", "scaffold", ["--help"], ["--crate", "--name"]],
    ["verus", "trust-gate", ["--help"], ["--dir", "--check"]],
    ["lemmascript", "report", ["--help"], ["--axioms"]],
    ["lemmascript", "trust", ["--help"], ["--audit", "--root"]],
    ["lemmascript", "trust-gate", ["--help"], ["--dir", "--check"]],
    ["pulse-c", "trust", ["--help"], ["--run", "--spec", "--spec-out", "--whole", "--root"]],
    ["pulse-c", "trust-gate", ["--help"], ["--dir", "--check"]],
    ["pulse-csharp", "trust", ["--help"], ["--out", "--palcs", "--project", "--root"]],
    ["pulse-csharp", "trust-gate", ["--help"], ["--dir", "--check"]],
    ["tla", "tlc", ["--help"], ["--config"]],
    ["tla", "cfg", ["--help"], ["--out"]],
    ["verus", "source", ["--help"], ["--list"]],
    ["verus", "mutate", ["--help"], ["--kind", "--check", "--work", "--out", "--input", "--root", "--cwd", "--max", "--seed", "--timeout", "--jobs", "--sample", "--budget"]],
    ["verus", "differential", ["--help"], ["--out", "--seed", "--cases", "--timeout", "--root"]],
    ["verus", "spec-quality", ["--help"], ["--unit", "--report", "--phase", "--relation", "--source", "--spec", "--spot", "--proof", "--tests", "--claims", "--review", "--coverage-note", "--scratch", "--root", "--out"]],
  ];

  for (const [cmd, name, args, flags] of expectedFlags) {
    const result = await helpFor(cmd, name, args);
    assert.equal(result.code, 0, `${cmd} ${name ?? ""}`);
    const optionTerms = extractOptionFlags(result.out);
    for (const flag of flags) {
      assert.ok(optionTerms.has(flag), `pdd-kit tool ${cmd} ${name ?? ""} --help Options terms must include ${flag} (found: ${[...optionTerms].join(", ")})`);
    }
  }
});

test("CLI boundary: --help takes precedence over flag values and unknown flags on plan check, and tla cfg exits 1 on a model it can't read", async () => {
  for (const args of [
    ["tool", "plan", "check", "--repo", "--help"],
    ["tool", "plan", "check", "--help", "--unknown"],
  ]) {
    const res = await runCli(args);
    assert.equal(res.code, 0, `${args.join(" ")} stderr: ${res.stderr}`);
    assert.equal(res.stderr, "", `${args.join(" ")} writes nothing to stderr`);
    assert.match(res.stdout, /\nUsage:\n  pdd-kit tool /);
  }

  const missingCfg = await runCli(["tool", "tla", "cfg", "DOES_NOT_EXIST_12345.json"]);
  assert.equal(missingCfg.code, 1, "tla cfg exits 1 on a model it can't read");
  assert.match(missingCfg.stderr, /^tla cfg couldn't run: DOES_NOT_EXIST_12345\.json can't be read: ENOENT/);
});

test("spec-quality --help example shapes actually PASS for both in-place and model relations", async t => {
  const dir = temporary("pdd-kit-tool-help-gate-");
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeQualityFiles(dir);

  const specReportPath = join(dir, "mut-spec.json");
  const modelReportPath = join(dir, "mut-model.json");
  const diffReportPath = join(dir, "diff-report.json");
  await writeFile(specReportPath, JSON.stringify(await mutationReport(dir, "spec", [qualityFiles.spec])));
  await writeFile(modelReportPath, JSON.stringify(await mutationReport(dir, "model", [qualityFiles.model])));
  await writeFile(diffReportPath, JSON.stringify(await differentialReport(dir)));

  // in-place (verus): one spec mutation report passes --phase plan
  const inPlaceOut: string[] = [];
  const inPlaceCode = await runTool(
    "verus",
    "spec-quality",
    ["--unit", "Increment", "--phase", "plan", "--report", specReportPath, "--spec", qualityFiles.spec, "--spot", qualityFiles.spots, "--root", dir],
    { out: text => void inPlaceOut.push(text), err: text => void inPlaceOut.push(text) },
    signal(),
  );
  assert.equal(inPlaceCode, 0, inPlaceOut.join(""));
  assert.match(inPlaceOut.join(""), /^SPEC QUALITY PASS: Increment, planning, in-place\.\n  Increment: spec mutants: \d+ of \d+ killed, score 100%/);

  // model (tla): spec mutation + model mutation + differential reports + --source pass --phase plan
  const modelOut: string[] = [];
  const modelCode = await runTool(
    "tla",
    "spec-quality",
    [
      "--unit", "Increment", "--phase", "plan",
      "--report", specReportPath, "--report", modelReportPath, "--report", diffReportPath,
      "--source", qualityFiles.model, "--spec", qualityFiles.spec, "--spot", qualityFiles.spots, "--root", dir,
    ],
    { out: text => void modelOut.push(text), err: text => void modelOut.push(text) },
    signal(),
  );
  assert.equal(modelCode, 0, modelOut.join(""));
  assert.match(modelOut.join(""), /^SPEC QUALITY PASS: Increment, planning, model\.\n  Increment: spec mutants: \d+ of \d+ killed, score 100%; model mutants: \d+ of \d+ killed, score 100%; differential:/);

  // Confirm the tla --help example actually includes all three --report flags and --source
  for (const backend of ["tla"]) {
    const help = await helpFor(backend, "spec-quality", ["--help"]);
    const example = help.out.slice(help.out.indexOf("\nExample:\n"));
    assert.equal((example.match(/--report /g) ?? []).length, 3, `${backend} spec-quality example must pass 3 --report flags`);
    assert.ok(example.includes("--source "), `${backend} spec-quality example must include --source`);
  }
});

// A plain build or test run never reads the contracts, so a contract's mutant passes it and survives: each example runs
// the backend's own check, and shows --check with a command of the project's own beside it.
test("each backend's mutate --help example runs the backend's own check, and one beside it passes --check", async () => {
  for (const [backend, own, input, file] of [
    ["verus", "'cargo verus verify --test spots'", "tests/spots.rs", "src/lib.rs"],
    ["lemmascript", "'<command>'", "src/limit-range.test.ts", "src/limit-range.ts"],
    ["pulse-c", "'<command>'", "tests/ring_test.c", "src/ring.c"],
    ["pulse-csharp", "'<command>'", "tests/LedgerTests.cs", "src/Ledger.cs"],
    ["tla", `'pdd-kit tool tla tlc src/Handshake.model/MCHandshake.tla | grep -q "^PASS:"'`, "src/Handshake.model/HandshakeSpots.tla", "src/Handshake.model/HandshakeSpec.tla"],
  ]) {
    const help = await helpFor(backend, "mutate", ["--help"]);
    assert.equal(help.out.slice(help.out.indexOf("\nExample:\n"), help.out.indexOf("\nExpected output:\n")), [
      "",
      "Example:",
      `  pdd-kit tool ${backend} mutate --kind spec \\`,
      "    --work /tmp/mut-work --out /tmp/mut-spec.json \\",
      `    --input ${input} ${file}`,
      `  pdd-kit tool ${backend} mutate --kind spec \\`,
      `    --check ${own} \\`,
      "    --work /tmp/mut-work --out /tmp/mut-spec.json \\",
      `    --input ${input} ${file}`,
      "",
    ].join("\n"), backend);
  }
});

test("tla mutate --help example check command exits 0 only on PASS and exits 1 on COUNTEREXAMPLE/UNCHECKED/ERROR", async () => {
  const help = await helpFor("tla", "mutate", ["--help"]);
  const exampleBlock = help.out.slice(help.out.indexOf("\nExample:\n"), help.out.indexOf("\nExpected output:\n"));
  const match = /--check '([^']+)'/.exec(exampleBlock);
  assert.ok(match?.[1], "tla mutate --help Example must include a --check command");
  const checkCmd = match[1];
  assert.match(checkCmd, /grep -q "\^PASS:"/, "tla mutate --help check must fail unless classified PASS");

  const runPipe = (output: string) => new Promise<number>(done => {
    const child = execFile("sh", ["-c", 'grep -q "^PASS:"'], (error) => {
      done(error ? Number(error.code ?? 1) : 0);
    });
    child.stdin?.end(output);
  });

  const passText = describeTlcOutcome({ kind: "pass", distinct: 4, generated: 6, depth: 2 });
  const counterexampleText = describeTlcOutcome({ kind: "counterexample", violation: "Invariant Safe is violated.", steps: [] });
  const uncheckedText = describeTlcOutcome({ kind: "unchecked", reasons: ["depth bound"] });
  const errorText = describeTlcOutcome({ kind: "error", message: "syntax error", steps: [] });

  assert.equal(await runPipe(passText), 0, "PASS exits 0");
  assert.equal(await runPipe(counterexampleText), 1, "COUNTEREXAMPLE exits 1 (kills mutant)");
  assert.equal(await runPipe(uncheckedText), 1, "UNCHECKED exits 1");
  assert.equal(await runPipe(errorText), 1, "ERROR exits 1");
});

test("every backend tool's --help lists exit codes 0, 1 and 2, each once with what it means", async () => {
  for (const backend of registry) {
    for (const name of Object.keys(backend.tools)) {
      const help = await helpFor(backend.id, name, ["--help"]);
      assert.equal(help.code, 0, `${backend.id} ${name}`);
      const section = help.out.split("\nExit codes:\n")[1]?.split("\n\n")[0] ?? "";
      const terms = section.split("\n").flatMap(line => /^ {2}(\d+) {2,}\S/.exec(line)?.[1] ?? []);
      assert.deepEqual(terms.filter(term => ["0", "1", "2"].includes(term)), ["0", "1", "2"], `${backend.id} ${name}: ${section}`);
      assert.equal(new Set(terms).size, terms.length, `${backend.id} ${name}: each code once`);
    }
  }
});

test("a help text that points to a page names it as pdd-kit's, since the reader's own project has no such file, and the page is in the core package, which installs it", async () => {
  const texts = [usage(), (await runCli(["tool", "plan", "check", "--help"])).stdout];
  let pages = 0;
  for (const text of texts) {
    const flat = text.replace(/\s+/g, " ");
    for (const match of flat.matchAll(/(\S+ )?((?:docs\/[\w/.-]+|USAGE|README)\.md)/g)) {
      pages++;
      assert.ok(match[1] === "pdd-kit's " || match[1] === "its ", `"${match[0]}" doesn't say the page is pdd-kit's: ${flat}`);
      assert.ok(existsSync(join(packageRoot, match[2]!)), `${match[2]} isn't in pdd-kit's core package, which installs it`);
    }
  }
  assert.ok(pages >= 1, `the help texts name ${pages} pages`);
});
