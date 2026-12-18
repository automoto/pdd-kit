import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { skillsRoot } from "./support/skills.ts";

/**
 * The rules in the workflow skills whose loss would change what an agent does: what it may do without asking, what it
 * must never do, when work counts as reviewed or proved, and where it keeps the plan. Each check looks for the rule, in
 * any line wrapping, so rewording a rule keeps it passing and dropping the rule fails it.
 */

/** A core skill's SKILL.md, its whitespace folded to single spaces. */
async function skill(name: string): Promise<string> {
  return (await readFile(join(skillsRoot, "core", name, "SKILL.md"), "utf8")).replace(/\s+/g, " ");
}

/** A core skill's SKILL.md and every reference it ships, whitespace folded. */
async function skillWithReferences(name: string): Promise<string> {
  const dir = join(skillsRoot, "core", name, "references");
  const references = (await readdir(dir).catch(() => [] as string[])).filter(file => file.endsWith(".md")).sort();
  const parts = await Promise.all(references.map(file => readFile(join(dir, file), "utf8")));
  return [await skill(name), ...parts].join(" ").replace(/\s+/g, " ");
}

test("setup installs what a backend needs without asking, never with sudo, and is done only when the real check passes on real code", async () => {
  const setup = await skill("pdd-setup");
  assert.match(setup, /Do setup inline and without asking/);
  assert.match(setup, /Never use `sudo` or a system package manager/);
  assert.match(setup, /report the exact command for the user to run as a blocker/);
  assert.match(setup, /Don't commit, publish, launch, deploy or touch production unless asked/);
  assert.match(setup, /real check command exits 0 on real code/);
  assert.match(setup, /`pdd-kit tool <backend> knowledge <source file>`/);
  assert.match(setup, /Use the versions pdd-kit installs, never ones from a guide or memory/);
  assert.match(setup, /no implementation yet[^.]*small example/i);
  assert.match(setup, /setup smoke test, not a proof of application code/);
  const manual = await skill("pdd-kit-manual");
  assert.match(manual, /set up each unit's backend with `pdd-setup`, inline and without asking/);
  assert.match(manual, /a request that needs formal verification already authorizes the setup it needs/);
});

test("a setup guide holds setup instructions only, and the run's evidence goes in the reply", async () => {
  const setup = await skill("pdd-setup");
  assert.match(setup, /only setup instructions: prerequisites and install commands, where the proofs live, the check command and its directory, and the host build and integration test commands\. No walkthroughs, proof coverage, trust analysis, logs or results\./);
  assert.match(setup, /In the final response, report what changed, how the host uses the verified code, each command with its exit code, what is trusted and unproven, and any blocker/);
  assert.match(await skill("pdd-ship"), /Keep `DEV_SETUP\.md` to setup instructions: no walkthroughs, logs, coverage, trust decisions or run results\./);
});

test("shipping makes the release build and CI gate the verified code, and never launches or deploys without an explicit request", async () => {
  const ship = await skill("pdd-ship");
  assert.match(ship, /The build must fail when the verified code doesn't build, never fall back to an unverified copy of the same logic/);
  assert.match(ship, /failing the job on a non-zero exit, before any step that publishes or deploys/);
  assert.match(ship, /Without CI, add the check to the project's build or test entry point and say that nothing enforces the proof yet/);
  assert.match(ship, /A non-zero verifier or build result rules out any readiness, launch or deployment claim/);
  assert.match(ship, /don't deploy or publish without explicit authorization/);
  assert.match(ship, /Editing CI files doesn't authorize pushing them or starting a remote run/);
  assert.match(ship, /Deploy only on an explicit request, through the project's existing infrastructure/);
});

test("the manual reads a request to verify as formal verification of the implementation, and explicit limits win", async () => {
  const manual = await skill("pdd-kit-manual");
  assert.match(manual, /formally verify the implementation against what it is meant to do/);
  assert.match(manual, /Tests, lint, a code review, a written spec, or a model nothing ties to the code are not a substitute/);
  assert.match(manual, /don't ask whether they meant formal verification/);
  assert.match(manual, /names [^.]*backend, model or [^.]*step[^.]*that skill instead/i);
  assert.match(manual, /Explicit limits win: "tests only", "plan only" and "explain only" mean that work and nothing more/);
  assert.match(manual, /Don't silently reduce a codebase-wide request to one convenient function/);
  assert.match(manual, /\| Build, ship, CI gating, run or deploy \| `pdd-ship` \|/);
  assert.match(manual, /`pdd-plan`, then `pdd-prove`[^|]*ready[^|]*person [^|]*prove/i);
  const examples = (await readFile(join(skillsRoot, "core", "pdd-kit-manual", "references", "examples.md"), "utf8")).split("\n");
  for (const [prompt, next] of [
    ["help verify this codebase", /Formal verification of the implementation.*`pdd-plan`.*`pdd-prove`/],
    ["verify this repo by running tests only", /empirical evidence, with no formal claim/],
    ["plan only: how would we verify this codebase?", /Plan documentation only: paired plans and research.*No formal source edits, setup or proving/],
    ["explain only: what does the current proof guarantee?", /changing nothing/],
  ] as const) {
    const row = examples.find(line => line.includes(`"${prompt}"`));
    assert.ok(row, `examples.md maps "${prompt}"`);
    assert.match(row, next);
  }
});

test("new projects and fresh migrations default to native Lean without overriding the target", async () => {
  for (const name of ["pdd-kit-manual", "pdd-plan"]) {
    const text = await skill(name);
    assert.match(text, /new project or (?:a )?migration from scratch, [*]*default to Lean/i, name);
    assert.match(text, /existing target project's language/, name);
    assert.match(text, /source language[^.]*not|source language isn't its target/i, name);
  }
  for (const name of ["pdd-plan", "pdd-setup", "pdd-prove", "pdd-ship"]) {
    assert.match(await skill(name), /\.\.\/lean4\/SKILL\.md#native-lean-projects/, name);
  }
  assert.match(await skill("pdd-prove"), /research instead of recording `proved` for native Lean/i);
  const lean = await skill("lean4");
  assert.match(lean, /pdd-kit tool lean install/);
  assert.match(lean, /Reuse an existing project's `lean-toolchain`/);
  assert.match(lean, /lake --wfail build/);
  assert.match(lean, /#print axioms/);
  assert.match(lean, /not a PDD Kit backend ID/);
});

test("Lean layouts follow Lake modules rather than the upstream Rust workspace", async () => {
  const lean = await skill("lean4");
  assert.match(lean, /`Refunds\.lean` beside `Refunds\/`/);
  assert.match(lean, /`import Refunds\.Limit`/);
  assert.match(lean, /`Refunds\.Rounding\.Basic` lives at `Refunds\/Rounding\/Basic\.lean`/);
  assert.match(lean, /Don't invent `crates\/`, `src\/`/);
  assert.match(lean, /Preserve a real destination workspace and its configured source roots/);
  for (const name of ["pdd-plan", "pdd-setup", "lean-proof", "lean-mwe"]) {
    assert.match(await skill(name), /\.\.\/lean4\/SKILL\.md#package-layout/, name);
  }
  const layout = await skillWithReferences("create-plan-artifact");
  for (const tree of ["plans", "research"]) assert.ok(layout.includes(`${tree}/Refunds/Limit/issue_refund.md`));
});

test("planning chooses the target layout and checks new files only once they exist", async () => {
  const manual = await skill("pdd-kit-manual");
  assert.match(manual, /\| [^|]*new project[^|]*migration[^|]*\| `pdd-plan`/i);
  const plan = await skill("pdd-plan");
  assert.match(plan, /language, framework and kind of application/);
  assert.match(plan, /framework's starter or widely used projects/);
  assert.match(plan, /migration[^.]*target project's conventions/i);
  assert.match(plan, /create [^.]*manifest[^.]*modules/i);
  assert.match(plan, /checks only existing files/);
  assert.match(plan, /rerun `pdd-kit tool backend[^`]*` [^.]*skeleton/i);
  for (const text of [manual, plan]) assert.doesNotMatch(text, /No (?:new|extra) crate, package or folder\.|never product code/i);
});

test("planning links the actual annotated signatures, keeps existing bodies and leaves new work for proof", async () => {
  const plan = await skill("pdd-plan");
  assert.match(plan, /signature and contract in [^.]*target module/);
  assert.match(plan, /leave new implementation and proof bodies empty/i);
  assert.match(plan, /syntax requires [^.]*planning stub/);
  assert.match(plan, /annotate existing functions without [^.]*bodies/i);
  assert.match(plan, /link [^.]*source files and symbols/i);
  assert.match(plan, /checking [^.]*spec[^.]*does not prove [^.]*body/i);
  assert.match(await skill("create-plan-artifact"), /draft until [^.]*pin [^.]*links [^.]*commit/);
  assert.match(await skill("pdd-kit-manual"), /"plan only"[^.]*\. Don't [^.]*scaffold or edit source/);
});

test("specs and proofs go in place: one spec module per crate or package, a TRUSTED comment above each assumption and models beside their owners", async () => {
  for (const name of ["pdd-setup", "pdd-kit-manual"]) {
    const text = await skill(name);
    assert.match(text, /[Ee]ach crate or package has one spec module, inside it/, `${name}: one spec module`);
    assert.match(text, /[Ee]very assumption carries a `\/\/ TRUSTED: <why>` comment directly above it/, `${name}: the reason sits on the assumption`);
    assert.match(text, /TLA\+ model in `<Module>\.model\/` beside the code/, `${name}: model beside its owner`);
    assert.match(text, /Never copy code into a folder of its own and have the host import a proven core from there/, `${name}: no copied core`);
  }
  const plan = await skill("pdd-plan");
  for (const name of ["pdd-plan", "pdd-setup", "pdd-prove", "pdd-ship", "pdd-kit-manual", "tla", "lemmascript-typescript", "create-plan-artifact"]) {
    assert.doesNotMatch(await skill(name), /\bmodels\//, name);
  }
  assert.match(plan, /TLA\+ model beside the code/);
  assert.match(plan, /nearest common source owner/);
  assert.match(plan, /standalone protocol its own logical module/);
  assert.match(plan, /no model is needed[^.]*don't create/i);
  assert.match(plan, /\*\*Never `verified\/`\.\*\* Nothing new goes there/);
});

test("the verifier proves the example that runs as a test and rejects the wrong answer separately", async () => {
  for (const name of ["pdd-kit-manual", "pdd-plan", "pdd-setup"]) {
    const text = await skill(name);
    assert.match(text, /`pdd_spot`[^.]*verifier proves[^.]*test runner runs/i, name);
    assert.match(text, /`pdd_refute`[^.]*outside [^.]*test run/i, name);
    assert.match(text, /verifier must reject [^.]*wrong answer/i, name);
  }
});

test("the LemmaScript example rejects the wrong result for the same call", async () => {
  const text = await skill("lemmascript-typescript");
  const examples = [...text.matchAll(/ensures \\result === (-?\d+) export function (?:spot|refute)Distance\(\): number \{ return (distance\([^)]*\))/g)];
  assert.equal(examples.length, 2);
  assert.equal(examples[0]![2], examples[1]![2]);
  assert.notEqual(examples[0]![1], examples[1]![1]);
});

test("standalone specs have production owners and domain names before a caller exists", async () => {
  for (const name of ["pdd-kit-manual", "pdd-setup", "pdd-prove", "lean4", "tla", "create-plan-artifact"]) {
    assert.match(await skillWithReferences(name), /pdd-plan\/SKILL\.md#standalone-specifications/, name);
  }
  const plan = await skill("pdd-plan");
  assert.match(plan, /standalone spec as production source/i);
  assert.match(plan, /verification target includes it/i);
  assert.match(await skill("lean4"), /`canRefund` in `Refunds\/Limit\.lean`/);
  assert.match(await skillWithReferences("create-plan-artifact"), /`Refunds\/Limit\/can_refund\.md` below both roots/);
  assert.match(await skill("tla"), /SeatHold\.model\/SeatHold\.tla.*Don't invent source lines or replay evidence/);
});

test("nobody is asked which backend or tool checks the code, and a question asks only what changes what the code must do", async () => {
  const plan = await skill("pdd-plan");
  assert.match(plan, /Read the code, its tests, docs, issues, commit history and earlier sessions before asking anyone\./);
  assert.match(plan, /Ask only what none of those settles and what changes what the code must do\./);
  assert.match(plan, /Never ask which formal language, backend or tool to use\./);
  assert.match(plan, /with nobody to ask[^.]*record the assumption[^.]*continue planning/i);
  assert.match(plan, /record the call in the plan as an assumed decision the reader can override/);
  assert.match(await skill("pdd-kit-manual"), /never ask which backend or tool checks the code/);
});

test("each workflow shows the journey through the system, even for a small inline answer", async () => {
  for (const name of ["pdd-kit-manual", "pdd-plan", "create-plan-artifact", "pdd-setup", "pdd-prove", "pdd-ship", "pl-research"]) {
    assert.match(await skill(name), /pdd-voice\/SKILL\.md#show-the-system/, name);
  }
  const voice = await skill("pdd-voice");
  assert.match(voice, /caller's action to the result[^.]*see/i);
  assert.match(voice, /refusal or recovery path/i);
  assert.match(voice, /single function, one line/i);
});

test("design proposals weigh stack-specific tradeoffs and turn feature ideas into candidate guarantees", async () => {
  for (const name of ["pdd-kit-manual", "pdd-plan", "create-plan-artifact"]) {
    assert.match(await skill(name), /architecture proposal\]\([^)]*references\/architecture\.md\)/, name);
  }
  const guide = await skillWithReferences("pdd-plan");
  assert.match(guide, /framework version[^.]*maintained example/i);
  assert.match(guide, /performance, accessibility[^.]*proof effort/i);
  assert.match(guide, /two scopes even in a short proposal/i);
  assert.match(guide, /correctness rule and a security rule.*concrete denial/i);
  assert.match(guide, /don't count proof text, tests or a model as verified production code/i);
  assert.match(guide, /entrypoint, contract or model, concrete scenarios and proof strategy/i);
  assert.match(guide, /optional features in research until the person accepts/i);
  assert.match(await skill("pl-research"), /link each observation to the source[^.]*checked/i);
});

test("clarification compares the same case visually and confirmation links only the plan, including on re-review", async () => {
  const voice = await skill("pdd-voice");
  assert.match(voice, /same concrete starting state and input for each option/i);
  assert.match(voice, /branch per variant[^.]*diagram/i);
  assert.match(voice, /align [^.]*outcomes/i);
  const artifact = await skill("create-plan-artifact");
  const review = artifact.slice(artifact.indexOf("## Review the plan with the engineer"), artifact.indexOf("## Answer questions"));
  assert.match(review, /one [^.]*question about [^.]*behavior/i);
  assert.match(review, /keep [^.]*progress[^.]*proof approval out/i);
  assert.match(review, /walkthrough .*in the question itself.*before the choices/i);
  assert.match(review, /→[^>]*→.*Plan: `plans\/[^`]+\.md`/);
  assert.match(review, /group[^.]*`__plan__\.md`/);
  assert.match(review, /repeat the plan path on each re-review/i);
  assert.doesNotMatch(review, /research\/|__research__\.md/i);
  assert.match(await skill("pdd-plan"), /intent review question.*only the actual plan path `plans\/<key>\.md`.*asking again/);
});

test("a stale bar calls for checking the current project before reloading, not guessing progress", async () => {
  const manual = await skill("pdd-kit-manual");
  assert.match(manual, /project rename[^.]*`pdd-kit tool progress show --format json` in the current project/i);
  assert.match(manual, /active key, step and `waitingOn`/);
  assert.match(manual, /record is current[^.]*reload the session/i);
});

test("only a pending review of the written plan waits on the person, and an answer isn't permission to prove", async () => {
  const plan = await skill("pdd-plan");
  assert.match(plan, /keep `plan\.intent` [^.]*clarifying/i);
  assert.match(plan, /`plan\.intent-review` only [^.]*written plan/i);
  assert.match(plan, /after each answer[^]*?`pdd-kit tool progress ref`[^]*?doesn't change [^.]*step/i);
  assert.match(plan, /`plan\.spec` [^.]*contract/i);
  assert.match(plan, /`plan\.write` [^.]*revis/i);
  assert.match(plan, /`Status: ready to prove`[^]*?`pdd-kit tool progress record <key> plan\.ready`/);
  assert.match(plan, /`approved` only [^.]*explicitly [^.]*prove/i);
  assert.match(plan, /`pdd-kit tool progress show --format json`/);
  assert.match(await skill("create-plan-artifact"), /after [^.]*answer[^.]*`pdd-plan`[^.]*progress/i);
});

test("an answered review with uncommitted source lines stays with the agent until the plan is ready", async () => {
  const plan = await skill("pdd-plan");
  const handoff = plan.slice(plan.indexOf("### After an answer"), plan.indexOf("## Report"));
  assert.match(handoff, /before [^.]*delegat[^.]*`pdd-kit tool progress show --format json`/i);
  assert.match(handoff, /`plan\.write` [^.]*pin[^.]*links/i);
  assert.match(handoff, /`pdd-kit tool plan check plans\/<key>\.md`[^]*?`Status: ready to prove`[^]*?`pdd-kit tool progress record <key> plan\.ready`/);
  assert.match(handoff, /before [^.]*report[^.]*`waitingOn`/i);
  const prove = await skill("pdd-prove");
  assert.match(prove, /`plan\.ready`[^.]*`approved`[^.]*`prove\.implement`/);
  assert.match(prove, /refus[^.]*stop [^.]*sequence/i);
  assert.match(prove, /don't use `blocked` during planning/i);
});

test("only missing source links call for a scoped local commit without asking, not routine progress", async () => {
  const artifact = await skill("create-plan-artifact");
  assert.match(artifact, /existing commit [^.]*exact lines/i);
  assert.match(artifact, /commit only [^.]*reviewed [^.]*locally [^.]*without asking/i);
  assert.match(artifact, /draft[^.]*no commits[^.]*local links/i);
  assert.match(artifact, /unrelated changes[^.]*staged/i);
  assert.match(artifact, /never push without permission/i);
  assert.match(artifact, /pin [^.]*links[^.]*rerun [^.]*check/i);
  const manual = await skill("pdd-kit-manual");
  assert.match(manual, /recording [^.]*progress [^.]*no commit/i);
  for (const text of [manual, await skill("pdd-plan"), artifact]) {
    assert.doesNotMatch(text, /permission for a local commit|ask [^.]*to commit/i);
  }
});

test("plan and proof reviews follow the same model preference without counting versions as families", async () => {
  for (const name of ["pdd-plan", "pdd-prove"]) {
    assert.match(await skill(name), /\(\.\.\/pdd-kit-manual\/SKILL\.md#choose-review-models\)/, name);
  }
  const manual = await skill("pdd-kit-manual");
  assert.match(manual, /current model catalog/i);
  assert.match(manual, /latest available model in each family unless the person requests otherwise/i);
  assert.match(manual, /versions [^.]*same family/i);
  assert.match(manual, /check which models actually ran/i);
});

test("a plan is reviewed by two independent reviewers and a proof attacked by two adversaries, each on another model family, within a round budget", async () => {
  const plan = await skill("pdd-plan");
  assert.match(plan, /two reviewers, separate agents on two model families other than yours/);
  assert.match(plan, /Each runs the checker itself/);
  assert.match(plan, /review passes when both approve in the same round/i);
  assert.match(plan, /stop after five rounds/i);
  assert.match(plan, /Start each reviewer as a sub-agent when your agent has them/);
  assert.match(plan, /When you can't get two independent reviewers, say so: the plan is then not reviewed\./);
  assert.match(plan, /Your own re-reading is not a review\./);
  const prove = await skill("pdd-prove");
  assert.match(prove, /two adversaries, separate agents on two model families other than yours/);
  assert.match(prove, /both adversaries fail to break it in the same round[^.]*own [^.]*checker/i);
  assert.match(prove, /A passing proof shows the code meets its spec, so they test for what it can't show:/);
  assert.match(prove, /A spec that doesn't match the person's intent: a vacuous spec that promises nothing/);
  assert.match(prove, /requirements that contradict each other so anything follows/);
  assert.match(prove, /A trusted or external call whose stated spec doesn't match what the call really does/);
  assert.match(prove, /A property outside the spec that is broken: performance and resource use, what the UI shows, or something that must eventually happen but never does\./);
  assert.match(prove, /They also look for an input where the code and the spec disagree, since a checker or a trusted assumption can be wrong\./);
  assert.match(prove, /Stop after ten rounds/);
  assert.match(prove, /Start each adversary as a sub-agent when your agent has them/);
  assert.match(prove, /When you can't start adversaries, the proof isn't done: report it as not attacked, never as a pass\./);
});

test("a passing checker leaves proof review open; only a clean round with current receipts lets shipping start", async () => {
  const prove = await skill("pdd-prove");
  assert.match(prove, /`pdd-kit tool <backend> trust`[^.]*`pdd-kit tool tla tlc`[^.]*only a receipt[^.]*never `proved`/i);
  assert.match(prove, /`prove\.repair`[^.]*new round[^.]*`prove\.attack --try <round>`/i);
  assert.match(prove, /`pdd-kit tool progress record <key> proved` from `prove\.attack` only after both reviews pass/i);
  assert.match(prove, /current passing receipts[^.]*every [^.]*file/i);
  assert.match(prove, /each backend[^.]*cover at least one file/i);
  assert.match(await skill("pdd-ship"), /`ship\.build` only after [^.]*`proved`/i);
  assert.match(await skill("pdd-kit-manual"), /inline check[^.]*not [^.]*reviewed proof/i);
});

test("proving fills only missing bodies and verifies both new and existing implementations in the approved modules", async () => {
  const prove = await skill("pdd-prove");
  assert.match(prove, /same modules [^.]*plan links/);
  assert.match(prove, /implement only [^.]*missing bodies/i);
  assert.match(prove, /prove existing implementations in place/i);
  assert.match(prove, /remove [^.]*planning stubs/i);
  assert.match(prove, /prove command [^.]*new and existing [^.]*approved contracts/);
  assert.match(prove, /never count [^.]*stub [^.]*proven/i);
});

test("open intent questions need explicit permission to prove under the recorded assumptions, not guessed answers", async () => {
  for (const name of ["pdd-kit-manual", "pdd-plan", "pdd-prove"]) {
    const text = await skill(name);
    assert.match(text, /open question[^.]*explicitly [^.]*prov[^.]*under [^.]*assumption/i, name);
    assert.doesNotMatch(text, /never blocks proving|your best judgment where it records none/i, name);
  }
  assert.match(await skill("pdd-plan"), /keep [^.]*question open[^.]*separately/i);
  assert.match(await skill("pdd-prove"), /report [^.]*conditional/i);
});

test("approved contracts without a plan are documented and checked before proof, not rewritten", async () => {
  const manual = await skill("pdd-kit-manual");
  assert.match(manual, /approved contracts[^|]*\|[^|]*`pdd-prove`[^|]*missing [^|]*plan and research/i);
  const prove = await skill("pdd-prove");
  assert.match(prove, /plan or research [^.]*missing[^.]*`create-plan-artifact`[^.]*unchanged contracts/i);
  assert.match(prove, /`plan\.backend --backend <backend>`[^.]*before `plan\.ready`/i);
  assert.match(prove, /pdd-plan\/SKILL\.md#6-write-the-plan/);
  assert.match(prove, /independent review[^.]*`pdd-kit tool plan check plans\/<key>\.md`/i);
  assert.match(prove, /already asked to prove [^.]*don't ask [^.]*again/i);
  assert.match(prove, /create-plan-artifact\/SKILL\.md#how-to-write-one/);
});

test("proving never bends the approved spec or takes an unchecked step", async () => {
  const prove = await skill("pdd-prove");
  assert.match(prove, /Never regenerate contracts from the plan's prose, weaken a clause, add a precondition, or change approved behavior to make a proof go through/);
  assert.match(prove, /Add no `assume`, `admit`, `sorry` or unchecked axiom/);
  assert.match(prove, /fix the underlying defect in the code or the proof, never by weakening the spec/);
  assert.match(prove, /When the defect is the spec itself, such as a vacuous spec or requirements that contradict each other, stop: that is a plan change/);
  assert.match(prove, /Only a pass is a proof\./);
});

test("planning and proving follow the same operation key and read decisions on the plan itself", async () => {
  for (const name of ["pdd-plan", "pdd-prove", "pdd-kit-manual"]) {
    const text = await skill(name);
    assert.match(text, /`plans\/<key>\.md`/);
    assert.match(text, /`research\/<key>\.md`/);
    assert.match(text, /`pdd-kit tool progress record <key> <step>`/);
    assert.match(text, /(?:below|under) `plans\/` without `\.md`/);
  }
  const plan = await skill("pdd-plan");
  assert.match(plan, /`## Decisions` in `plans\/<key>\.md`[^]*?`Status: draft`/);
  assert.match(plan, /Set the status to `ready to prove` only after `pdd-kit tool plan check` passes, both reviewers approved in the same round/);
  assert.match(plan, /Never store credentials or tokens in plan files or research\./);
  const prove = await skill("pdd-prove");
  assert.match(prove, /first-line status, `## Decisions`/);
  assert.match(prove, /don't start [^.]*until [^.]*`ready to prove`[^.]*person [^.]*prove/i);
  for (const name of ["pdd-plan", "pdd-prove", "pdd-setup", "pdd-ship", "pdd-voice", "pdd-kit-manual", "create-plan-artifact"]) {
    assert.doesNotMatch(await skillWithReferences(name), /state\.json|notes\.md|\.pdd-kit\/plans|decisions\.md|plan\.assets|<slug>/, name);
  }
});

test("readable plans mirror the target modules and migrate evidence without dropping operations", async () => {
  const artifact = await skillWithReferences("create-plan-artifact");
  assert.match(artifact, /plans\/__plan__\.md[^.]*research\/__research__\.md/);
  assert.match(artifact, /one pair per caller-visible entrypoint/i);
  assert.match(artifact, /identical relative paths and casing/i);
  assert.match(artifact, /trace each operation back to its owning source or proposed declaration/i);
  assert.match(artifact, /journey crosses modules[^.]*nearest common owner/i);
  assert.match(artifact, /re-exports and aliases/i);
  assert.match(artifact, /intermediate workspace folders, packages and leaves/i);
  assert.match(artifact, /upstream APIs to target entrypoints/i);
  assert.match(artifact, /nearest common owner/i);
  assert.match(artifact, /preserve human wording, decisions, review status, figures, evidence and guarantees/i);
  assert.match(artifact, /real implementation traces/i);
  assert.match(artifact, /adversarial scenario[^.]*security/i);
  assert.match(artifact, /walk each tree from its own root/i);
  assert.match(artifact, /broken links, orphaned documents, missing or duplicate entrypoints and remaining coverage gaps/i);
});

test("before deciding a tool can't take a construct, the agent reads the tool's source at the installed version and probes it", async () => {
  for (const name of ["pdd-plan", "pdd-prove"]) {
    const text = await skill(name);
    assert.match(text, /`pdd-kit tool <backend> source`/, `${name}: names the source command`);
    assert.match(text, /prob(?:e|ing) the construct/, `${name}: probes the construct`);
  }
});

test("the workflow skills search code structurally with ast_grep before text search", async () => {
  for (const name of ["pdd-plan", "pdd-prove"]) assert.match(await skill(name), /Use `ast_grep` for structural code search before text search/, name);
});

test("every workflow skill that writes for people points at pdd-voice and its words from inside the tools", async () => {
  for (const name of ["pdd-plan", "pdd-prove", "pdd-ship", "pdd-kit-manual", "create-plan-artifact"]) {
    assert.match(await skill(name), /\]\(\.\.\/pdd-voice\/SKILL\.md#words-from-inside-the-tools\)/, name);
  }
  const voice = await skill("pdd-voice");
  assert.match(voice, /never sign as the user or anyone else/);
  assert.match(voice, /never claim to be a person/);
  assert.match(voice, /Never call something proven unless a checker ran and passed\./);
});
