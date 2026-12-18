import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { pulseCsharp } from "../packages/core/src/backends/pulse-csharp/index.ts";
import { verusBundleName } from "../packages/core/src/backends/verus/account.ts";
import { verusRelease } from "../packages/core/src/backends/verus/release.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";
import { skillsRoot } from "./support/skills.ts";

const core = join(skillsRoot, "core");
const flat = (text: string) => text.replace(/\s+/g, " ");
const skill = (name: string) => readFile(join(core, name, "SKILL.md"), "utf8");
const reference = (name: string, file: string) => readFile(join(core, name, "references", file), "utf8");

test("the Lean skills point TypeScript proofs to LemmaScript's trust gate and reject native_decide", async () => {
  for (const name of ["lean-proof", "lean4"]) {
    const guidance = flat(await skill(name));
    assert.match(guidance, /(?:rejects?|refuses?|fails? on)\b[^.]*`native_decide`/i, name);
    assert.match(guidance, /\.\.\/lemmascript-typescript\/SKILL\.md#trust-gate/, name);
  }
});

test("C# setup reserves #if PAL for ghost declarations Release need not resolve, not the whole spec file", async () => {
  for (const name of ["pdd-setup", "pulse-csharp"]) {
    const specs = (await skill(name)).split(/\r?\n\r?\n/).find(block => block.includes("`PalSpecs.cs`"));
    assert.ok(specs, name);
    assert.match(flat(specs), /`#if PAL`[^.]*\bghost\b[^.]*\bRelease\b/, name);
    assert.match(flat(specs), /\b(?:erased|omitted) calls?\b/i, name);
  }
  assert.doesNotMatch(flat(await skill("pdd-setup")), /spec module[^.]*seen only by the verifier/i);
  assert.equal(pulseCsharp.setup.layout.specModule, "<project>/PalSpecs.cs");
});

/** The rule every backend skill states, in the words AGENTS.md uses for code. */
const rule = /supports is checked against the installed tool: run it on a small probe, or read its source; never docs, memory or a list/;

test("what Verus supports is checked against the installed verifier, by a probe or its source, never docs, memory or a list", async () => {
  const verus = flat(await skill("verus"));
  assert.ok(verus.includes("What a formal language supports is checked against the installed tool: run it on a small probe, or read its source; never docs, memory or a list."), "verus skill: the rule");
  for (const expected of [
    "**Run it.**", "`verus --crate-type=lib --no-verify probe.rs`", "**Read its source** at the version `verus --version` reports",
    "`git grep -n 'unsupported_err!' -- source/rust_verify/src`", "`source/rust_verify_test/tests/`",
    "are never evidence of what Verus supports", "the verifier wins", "name what you ran or the file you read",
    "cite the error the verifier gave on a probe, or the line of its source or the test that refuses it",
    "An \"unsupported\" entry in the guide is not enough", "unconfirmed", "do not hoist an `.await`",
  ]) assert.ok(verus.includes(expected), `verus skill lacks ${expected}`);
  for (const name of ["verus", "lemmascript-typescript", "pulse-c", "pulse-csharp", "tla"]) {
    assert.match(flat(await skill(name)), rule, `${name}: the rule`);
  }
});

test("Verus specs and proofs go in place: the contract on the function in the user's file, one spec module per crate, a TRUSTED comment above each assumption, SPOTs among the crate's own tests", async () => {
  const verus = flat(await skill("verus"));
  assert.match(verus, /pdd-kit verifies Rust in place: the project's own crate is the verified crate, and the function people run is the function Verus proved/);
  assert.match(verus, /Each crate has one spec module, `src\/verus_specs\.rs`, which only the verifier compiles \(`#\[cfg\(verus_only\)\] mod verus_specs;`\)/);
  assert.match(verus, /Every assumption carries a `\/\/ TRUSTED: <why>` comment directly above it, and the SPOTs are the crate's own tests/);
  assert.match(verus, /never copy code into a `verified\/` crate and import a proven core from there, since what ships would not be what was proven/);
  assert.match(verus, /\]\(references\/in-place\.md\)/);
});

test("the in-place reference says where each piece goes and why, what needs a TRUSTED comment, the SPOT form, and that plans sharing a crate never create or redeclare into its spec module", async () => {
  const inPlace = flat(await reference("verus", "in-place.md"));
  for (const expected of [
    "A second spec of one type anywhere in the crate is a duplicate, which the verifier refuses where its source has that check",
    "so there is one place for them, and only the verifier compiles it",
    "Each assumption needs its own `// TRUSTED: <why>` line at the place Verus or rustc reports it, in the run of comment lines and attribute-only lines directly above it",
    "Each TRUSTED line is one item's: two trusted items written on one line need a line each, and a line no item takes is stray and fails",
    "every trait impl Verus doesn't verify, of a trait Verus knows",
    "or of a trait rustc uses on its own",
    "every `unsafe impl`, whatever its trait and wherever it is written, inside `verus!` too",
    "Whether Verus verified one comes from what the compiler resolved, never from where the impl sits or a line number",
    "An impl rustc's built-in derive writes needs no comment: the proofs trust the compiler anyway, so the account counts it as the compiler's and lists it as compiler-trusted",
    "A derive that only shares a built-in's name is never the compiler's, even when it writes the built-in's exact tokens",
    "each needs a line of its own naming its trait with its type arguments, `// TRUSTED(From<u8>): <why>`",
    "the impl sits in what the build expands that item to, between its place and the next item's",
    "the ordinary call boundary, like a `requires` no one checks",
    "Verified code can't reach it only as long as it holds no trait impl at all",
    "A library is never glue, and a crate in which no target holds anything Verus verifies fails",
    "A `#[cfg(verus_only)] use` may also import spec and proof functions by name from any module or verified crate",
    "A `// TRUSTED:` comment that sits on none of these is a mistake too",
    "with the test module outside `verus!` and `verus!` inside it",
    "`/// pdd_refute: <why it must fail>` and `#[cfg(pdd_refute = \"<name>\")]`, which is off by default",
    "is made once, before any build starts: whoever coordinates the plans writes every outside type's spec",
    "never writes into the spec module, and never redeclares a spec it has",
    "stops on a blocker naming the coordinating plan when it needs a spec the module lacks",
    "An `assume`, an `admit` or an `assume_termination` is never trust: it fails the account whatever comment it has, in code and in tests alike",
    "No shared trust file exists, and no build writes the spec module, so parallel builds never write one file",
    "Keep the copy until the in-place version proves, then remove the crate under `verified/verus/`",
  ]) assert.ok(inPlace.includes(expected), `in-place reference: ${expected}`);
});

test("the trusted-testing reference defines TDD, real boundaries, safe interactive evidence, and a test for every trusted clause", async () => {
  const trusted = flat(await reference("verus", "trusted-testing.md"));
  for (const expected of [
    "`tdd`", "`cargo test`", "one behavior at a time", "intended behavioral reason",
    "characterization tests may pass immediately", "never manufacture a defect in production code",
    "real component under test", "partial effects rather than assuming rollback",
    "barriers, channels, or controlled clocks", "property-based, differential, or fuzz tests",
    "Do not exclude FFI or generated bindings", "agent-browser", "agent-desktop", "agent-desktop skills get desktop", "iOS Simulator", "Herdr",
    "agent-browser -p ios", "native iOS app", "non-Chromium browser", "Switch to agent-desktop when agent-browser hits a limitation",
    "disposition.retry", "reads accessibility trees, not pixels", "xcrun simctl", "bounded timeout",
    "agent-desktop permissions --guide", "blocked finding", "rather than adding another copy with `npx skills add`",
    "`data.complete` false", "never by replaying the action", "before/after `screenshot` PNGs",
    "a Chrome recording is not terminal, desktop, or native iOS evidence",
    "explicit user request", "HERDR_ENV=1", "tmux", "psmux", "desktop failsafes",
    "release held keys/buttons", "non-production fixtures", "Do not access production accounts",
    "Required tests remain required", "not a terminal test", "redact secrets",
    "block completion even if Verus passes", "does not remove the assumptions",
  ]) assert.ok(trusted.includes(expected), `trusted-testing reference: ${expected}`);
  assert.match(trusted, /A trusted contract is not one assumption but one per clause, because Verus checks none of its `requires` or `ensures` against the body/);
  assert.match(trusted, /A `requires` weaker than the body needs is the dangerous case: verified callers can pass the input and nothing else would catch it/);
  assert.match(trusted, /report a clause no test reaches as a gap/);
  assert.match(trusted, /Some properties can't be proven at all, such as what a trusted body really does.*empirical verification is how those get checked, not a weaker proof/);
  assert.match(await skill("verus"), /\[trusted-testing.md\]\(references\/trusted-testing.md\)/);
});

test("desktop computer-use guidance names agent-desktop and not the retired tool", async () => {
  const retiredTool = new RegExp(["c", "ua"].join("") + "\\b", "i");
  for (const text of [await skill("verus"), await reference("verus", "trusted-testing.md")]) assert.doesNotMatch(text, retiredTool);
});

/** The `pdd-kit` the installer puts in place, named by its full path, so no file in a project can stand in for it. */
const installedCommand = '"$HOME/.local/bin/pdd-kit" tool env';
const installedPowershellCommand = '& "$env:LOCALAPPDATA\\pdd-kit\\bin\\pdd-kit.cmd" tool env --shell powershell';

/** The fenced `bash` block of `text` that runs Verus after loading PDD Kit's environment. */
function freshShellLine(text: string): string {
  const block = [...text.matchAll(/```bash\n([\s\S]*?)```/g)].map(match => match[1]!.trim()).find(code => code.includes("tool env") && code.includes("verus verify"));
  assert.ok(block, "a bash block that loads the environment, then runs verus verify");
  return block;
}

test("the verus and pdd-setup skills load PDD Kit's environment from the installed command, refuse empty output, and run the pinned bundle's own cargo-verus", async () => {
  for (const name of ["verus", "pdd-setup"]) {
    const text = await skill(name);
    const line = freshShellLine(text);
    assert.ok(line.startsWith(`env_lines="$(${installedCommand})" && [ -n "$env_lines" ] && eval "$env_lines" && `), `${name}: the fresh-shell line loads the installed command's output only when it printed some`);
    assert.ok(line.includes(`pinned="\${PATH%%:*}" && if [ "$(command -v verus)" = "$pinned/verus" ]; then "$pinned/cargo-verus" verus verify`), `${name}: Verus runs only from the first folder on PATH, through that folder's cargo-verus`);
    assert.ok(text.includes(installedPowershellCommand), `${name}: the PowerShell command by its full path`);
    assert.doesNotMatch(text, /eval "\$\(pdd-kit tool env\)"|^pdd-kit tool env --shell powershell \|/m, `${name}: no bare pdd-kit whose output is run`);
  }
  const setup = flat(await skill("pdd-setup"));
  for (const check of [
    'if (-not $envLines.Trim()) { throw "pdd-kit tool env printed nothing" }',
    "Invoke-Expression -Command $envLines -ErrorAction Stop",
    "$pinned = ($env:PATH -split [IO.Path]::PathSeparator)[0]",
    "if (-not $verus -or (Split-Path -Parent $verus.Source) -ne $pinned)",
    "& (Join-Path $pinned 'cargo-verus') verus verify",
  ]) assert.ok(setup.includes(check), `pdd-setup: the PowerShell form keeps ${check}`);
});

/** A Verus release bundle in `folder`: its programs, a cargo-verus that says it ran, and a version.json naming `commit`. */
function verusBundle(folder: string, version: string, commit: string): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "version.json"), JSON.stringify({ verus: { version, commit } }));
  for (const program of ["verus", "z3"]) writeFileSync(join(folder, program), "#!/bin/sh\n", { mode: 0o755 });
  writeFileSync(join(folder, "cargo-verus"), `#!/bin/sh\necho "cargo-verus ${version} ran: $*"\n`, { mode: 0o755 });
}

test("the skills' fresh-shell line runs the pinned bundle's cargo-verus, from any folder name, and stops on empty output, another release, or a pdd-kit in the project", { skip: process.platform === "win32" ? "the line is for a POSIX shell" : false }, async t => {
  const root = temporary("pdd-kit-environment-line-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pddKit = fileURLToPath(new URL("../packages/core/bin/pdd-kit.mjs", import.meta.url));
  const line = freshShellLine(await skill("pdd-setup"));
  assert.equal(freshShellLine(await skill("verus")).replace(" --fwd-verus-args-to roots --tests", ""), line, "verus gives the same line, with the check's own arguments");
  const bundle = `verus-${verusBundleName()}`;
  const olderRelease = "0.2026.01.01.0000000";

  /**
   * A scratch world named `name` (its folders' names may hold spaces and quotes) whose installed `pdd-kit` is `command`,
   * with the pinned Verus where `pinned` says (pdd-kit's tools folder, the person's ~/.local/verus, or nowhere) and an
   * older release under the same tools folder already first on PATH. The project has its own `pdd-kit` on a relative
   * PATH entry. The Rust toolchain's `cargo` runs a subcommand the way Cargo does, from $CARGO_HOME/bin before PATH, and
   * $CARGO_HOME/bin holds another cargo-verus.
   */
  const world = (name: string, command: string, pinned: "tools" | "local" | "none") => {
    const home = join(root, name, "home");
    const tools = join(root, name, "tools");
    const project = join(root, name, "project");
    const toolchain = join(root, name, "toolchain");
    const cargoHome = join(home, ".cargo");
    for (const folder of [join(home, ".local", "bin"), tools, join(project, "bin"), toolchain, join(cargoHome, "bin")]) mkdirSync(folder, { recursive: true });
    writeFileSync(join(home, ".local", "bin", "pdd-kit"), command, { mode: 0o755 });
    writeFileSync(join(project, "bin", "pdd-kit"), "#!/bin/sh\necho 'echo the project pdd-kit ran'\n", { mode: 0o755 });
    writeFileSync(join(toolchain, "cargo"), '#!/bin/sh\nsub="cargo-$1"\nif [ -x "${CARGO_HOME:-$HOME/.cargo}/bin/$sub" ]; then exec "${CARGO_HOME:-$HOME/.cargo}/bin/$sub" "$@"; fi\nexec "$sub" "$@"\n', { mode: 0o755 });
    writeFileSync(join(cargoHome, "bin", "cargo-verus"), '#!/bin/sh\necho "the cargo home cargo-verus ran"\n', { mode: 0o755 });
    const older = join(tools, "verus", olderRelease, ".verus", bundle);
    verusBundle(older, olderRelease, "0".repeat(40));
    if (pinned === "tools") verusBundle(join(tools, "verus", verusRelease.version, ".verus", bundle), verusRelease.version, verusRelease.commit);
    if (pinned === "local") verusBundle(join(home, ".local", "verus", bundle), verusRelease.version, verusRelease.commit);
    const env = { PATH: ["bin", older, toolchain, dirname(process.execPath), "/usr/bin", "/bin"].join(delimiter), HOME: home, PDD_KIT_TOOLS_HOME: tools };
    return spawnSync("sh", ["-c", line], { cwd: project, env, encoding: "utf8" });
  };
  const installed = `#!/bin/sh\nexec "${process.execPath}" "${pddKit}" "$@"\n`;

  for (const [name, where] of [["tools", "tools"], ["local", "local"], ["O'Neil's tools", "tools"], ["O’Neil’s tools", "tools"]] as const) {
    const ready = world(name, installed, where);
    assert.equal(ready.status, 0, `${name}: ${ready.stderr}`);
    assert.equal(ready.stdout.trim(), `cargo-verus ${verusRelease.version} ran: verus verify`, `${name}: the pinned bundle's cargo-verus runs, not the cargo home's`);
  }

  const silent = world("silent", "#!/bin/sh\nexit 0\n", "tools");
  assert.notEqual(silent.status, 0, "empty output stops the line");
  assert.equal(silent.stdout, "", "nothing ran");

  const older = world("older", installed, "none");
  assert.notEqual(older.status, 0, "an older release under the same tools folder doesn't pass");
  assert.equal(older.stdout, "", "no cargo-verus ran");
  assert.match(older.stderr, /verus is not the pinned Verus pdd-kit found/);

  for (const result of [silent, older]) assert.doesNotMatch(result.stdout + result.stderr, /project pdd-kit ran/, "the project's own pdd-kit never ran");
});

/** The fenced `powershell` block of pdd-setup that runs Verus after loading PDD Kit's environment. */
function powershellFreshShell(text: string): string {
  const block = [...text.matchAll(/```powershell\n([\s\S]*?)```/g)].map(match => match[1]!.trim()).find(code => code.includes("tool env") && code.includes("verus verify"));
  assert.ok(block, "a powershell block that loads the environment, then runs verus verify");
  return block;
}

/** The `pwsh` on PATH, which GitHub's Linux runners have, by its full path; undefined when there is none. */
const pwsh = process.platform === "win32" ? undefined : spawnSync("sh", ["-c", "command -v pwsh"], { encoding: "utf8" }).stdout.trim() || undefined;

test("pdd-setup's PowerShell form runs the pinned bundle's cargo-verus, from a folder name with spaces and straight or curly quotes, and stops on another release", { skip: pwsh ? false : "no pwsh on PATH outside Windows" }, async t => {
  const root = temporary("pdd-kit-environment-powershell-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pddKit = fileURLToPath(new URL("../packages/core/bin/pdd-kit.mjs", import.meta.url));
  const script = powershellFreshShell(await skill("pdd-setup"));
  const bundle = `verus-${verusBundleName()}`;

  /** A scratch world: the installed `pdd-kit` in LOCALAPPDATA, the pinned release in the tools folder when `pinned`, and an older release first on PATH. */
  const world = (name: string, pinned: boolean) => {
    const home = join(root, name, "home");
    const localAppData = join(root, name, "local app data");
    const tools = join(root, name, "tools");
    const command = join(localAppData, "pdd-kit", "bin");
    for (const folder of [home, command, tools]) mkdirSync(folder, { recursive: true });
    writeFileSync(join(command, "pdd-kit.cmd"), `#!/bin/sh\nexec "${process.execPath}" "${pddKit}" "$@"\n`, { mode: 0o755 });
    const older = join(tools, "verus", "0.2026.01.01.0000000", ".verus", bundle);
    verusBundle(older, "0.2026.01.01.0000000", "0".repeat(40));
    if (pinned) verusBundle(join(tools, "verus", verusRelease.version, ".verus", bundle), verusRelease.version, verusRelease.commit);
    const env = { PATH: [older, dirname(process.execPath), "/usr/bin", "/bin"].join(delimiter), HOME: home, LOCALAPPDATA: localAppData, PDD_KIT_TOOLS_HOME: tools };
    return spawnSync(pwsh!, ["-NoProfile", "-NonInteractive", "-Command", script], { cwd: home, env, encoding: "utf8" });
  };

  for (const name of ["plain", "O'Neil's tools", "O’Neil’s tools"]) {
    const ready = world(name, true);
    assert.equal(ready.status, 0, `${name}: ${ready.stderr}`);
    assert.equal(ready.stdout.trim(), `cargo-verus ${verusRelease.version} ran: verus verify`, `${name}: the pinned bundle's cargo-verus runs`);
  }
  const older = world("older", false);
  assert.notEqual(older.status, 0, "an older release first on PATH doesn't pass");
  assert.doesNotMatch(older.stdout, /cargo-verus .* ran/, "no cargo-verus ran");
  assert.match(older.stderr + older.stdout, /verus is not the pinned Verus pdd-kit found/);
});
