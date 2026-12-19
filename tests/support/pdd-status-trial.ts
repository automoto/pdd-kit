import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { lscPin } from "../../packages/core/src/backends/lemmascript/pins.ts";
import { isReleaseTag } from "../../packages/core/src/release-rules.ts";
import { resolveProgram, spawnProgramSync, thisNode, type ResolvedProgram } from "../../packages/core/src/program-launch.ts";
import { sessionEnvironment } from "../../packages/core/src/session.ts";

const usage = `Builds a small TypeScript project and walks it through every step /pdd-status shows, with the real
pdd-kit tools and a real LemmaScript proof. Each recorded step is one git commit, so
\`git log --stat\` in the project maps each step to the files it wrote.

Usage:
  node tests/support/pdd-status-trial.ts <dir> [--force] [--skip-mutation]

Arguments:
  <dir>  Where to build the project, such as ~/dev/sandbox/pdd-status-trial.

Options:
  --force          Delete <dir> first when it already holds files.
  --skip-mutation  Skip mutation testing, which runs lake once per mutant.
  -h, --help       Prints this help text and exits.`;

const pddKitEntry = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "bin", "pdd-kit.mjs");
const key = "refunds/refund_amount";
const unit = ["src/refunds.ts", "src/refunds.test.ts"];

const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) {
  console.log(usage);
  process.exit(0);
}
const unknown = args.find(arg => arg.startsWith("-") && !["--force", "--skip-mutation"].includes(arg));
if (unknown !== undefined) {
  console.error(`unknown option ${unknown}\n\n${usage}`);
  process.exit(2);
}
const target = args.find(arg => !arg.startsWith("-"));
if (target === undefined) {
  console.error(`name the folder to build the project in\n\n${usage}`);
  process.exit(2);
}
const root = resolve(target);
const scratch = `${root}.scratch`;
const force = args.includes("--force");
const skipMutation = args.includes("--skip-mutation");

const agentVariables = /^(ATOMIC_|PI_|CLAUDE|CODEX_|COPILOT_|GEMINI_|OPENCODE|DROID_|FACTORY_|KIRO_|AMP_)/;
const environment: NodeJS.ProcessEnv = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !agentVariables.test(name))),
  GIT_AUTHOR_NAME: "PDD Status Trial", GIT_AUTHOR_EMAIL: "trial@example.invalid",
  GIT_COMMITTER_NAME: "PDD Status Trial", GIT_COMMITTER_EMAIL: "trial@example.invalid",
};

interface Ran { status: number; out: string }

function stop(problem: string): never {
  console.error(problem);
  process.exit(1);
}

const git: ResolvedProgram = resolveProgram("git") ?? stop("git isn't in any absolute folder of PATH");

function run(program: ResolvedProgram, commandArgs: readonly string[], options: { allowFailure?: boolean } = {}): Ran {
  const shown = [program === thisNode ? "node" : program === git ? "git" : program, ...commandArgs].join(" ");
  console.log(`  $ ${shown}`);
  const result = spawnProgramSync(program, commandArgs, { cwd: root, env: environment, encoding: "utf8", maxBuffer: 1 << 28 });
  const out = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  const status = result.status ?? 1;
  if (status !== 0 && !options.allowFailure) {
    console.error(out);
    throw new Error(`${shown} exited ${status}`);
  }
  return { status, out };
}

const pddKit = (...toolArgs: string[]) => run(thisNode, [pddKitEntry, "tool", ...toolArgs]);
const record = (step: string, ...flags: string[]) => pddKit("progress", "record", key, step, ...flags);
const recordSetup = (step: string) => pddKit("progress", "record", "--setup", "lemmascript", step);
const pinnedLsc = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "packages", "core", "bin", "pinned-lsc", "lsc.mjs");
const lscGen = async (file: string) => {
  Object.assign(environment, (await sessionEnvironment({ cwd: root })).env);
  run(thisNode, [pinnedLsc, "gen", "--backend=lean", file]);
};

function write(path: string, text: string) {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text.endsWith("\n") ? text : `${text}\n`);
}

function commit(message: string) {
  run(git, ["add", "-A"]);
  run(git, ["commit", "-q", "--allow-empty", "-m", message]);
}

const head = () => run(git, ["rev-parse", "HEAD"]).out.trim();
const permalink = (commit: string, path: string, from: number, to: number) => `https://github.com/example/pdd-status-trial/blob/${commit}/${path}#L${from}-L${to}`;

function step(title: string) {
  console.log(`\n== ${title}`);
}

const plainSource = `export function refundAmount(paid: number, requested: number): number {
  if (requested < 0) return 0;
  if (requested > paid) return paid;
  return requested;
}
`;

const invariantBound = "A refund never exceeds what was paid and is never negative";
const invariantFull = "A request within the payment is refunded in full";

const contractLines = [
  "//@ requires paid >= 0",
  `// ${invariantBound}`,
  "//@ ensures \\result >= 0 && \\result <= paid",
  "//@ ensures requested > paid ==> \\result === paid",
  "//@ ensures requested < 0 ==> \\result === 0",
  `// ${invariantFull}`,
  "//@ ensures requested >= 0 && requested <= paid ==> \\result === requested",
];
const specifiedSource = `${contractLines.join("\n")}\n${plainSource}`;
const signatureLine = contractLines.length + 1;
const functionEnd = contractLines.length + plainSource.trimEnd().split("\n").length;

const plainTests = `import assert from "node:assert/strict";
import { test } from "node:test";

import { refundAmount } from "./refunds.ts";

test("a partial refund", () => assert.equal(refundAmount(100, 30), 30));
`;

const spotTests = `import assert from "node:assert/strict";
import { test } from "node:test";

import { refundAmount } from "./refunds.ts";

// pdd_spot: A request within the payment is refunded in full.
//@ ensures \\result === 30
export function spotWithin(): number {
  return refundAmount(100, 30);
}
test("spotWithin", () => assert.equal(spotWithin(), 30));

// pdd_spot: A request above the payment refunds the payment.
//@ ensures \\result === 100
export function spotCapped(): number {
  return refundAmount(100, 150);
}
test("spotCapped", () => assert.equal(spotCapped(), 100));

// pdd_spot: A negative request refunds nothing.
//@ ensures \\result === 0
export function spotNegative(): number {
  return refundAmount(100, -5);
}
test("spotNegative", () => assert.equal(spotNegative(), 0));

// pdd_spot: A request of exactly the payment refunds the payment.
//@ ensures \\result === 100
export function spotFull(): number {
  return refundAmount(100, 100);
}
test("spotFull", () => assert.equal(spotFull(), 100));

// pdd_spot: A request of nothing refunds nothing.
//@ ensures \\result === 0
export function spotZero(): number {
  return refundAmount(100, 0);
}
test("spotZero", () => assert.equal(spotZero(), 0));

// pdd_refute: refund_exceeds_payment
//@ skip
//@ ensures \\result === 150
export function refuteOverRefund(): number {
  return refundAmount(100, 150);
}
`;

const lakefile = (roots: readonly string[]) => `import Lake
open Lake DSL
require LemmaScript from ".pdd-kit/vendor/LemmaScript"
package refunds where
  packagesDir := ".pdd-kit/vendor/LemmaScript/.lake/packages"
@[default_target]
lean_lib Src where
  srcDir := "src"
  roots := #[${roots.map(name => `\`«${name}»`).join(", ")}]
`;

const specRoots = ["refunds.types", "refunds.def", "refunds.test.types", "refunds.test.def", "refunds.test.proof"];
const proofRoots = [...specRoots, "refunds.proof"];

const proof = `import «refunds.def»

set_option velvet.semantics.termination "total"

prove_correct refundAmount by
  velvet_vcgen [refundAmount] with finish [Pure.refundAmount]
`;

const spotProof = (name: string, paid: number, requested: number) => `prove_correct ${name} by
  velvet_vcgen [${name}] with (expose_names)
  have h := refundAmount_spec ${paid} (${requested})
  simp only [Pure.${name}]
  simp_all (config := { decide := true })
`;

const testProof = `import «refunds.test.def»

set_option velvet.semantics.termination "total"

${spotProof("spotWithin", 100, 30)}
${spotProof("spotCapped", 100, 150)}
${spotProof("spotNegative", 100, -5)}
${spotProof("spotFull", 100, 100)}
${spotProof("spotZero", 100, 0)}`;

interface Decision { question: string; options: string; answer?: string }

const intentDecision: Decision = {
  question: "What does a request above the payment refund?",
  options: "Refund the payment in full, or refuse the request. The plan assumes the payment is refunded in full, since the checkout page already caps the field.",
  answer: "Refund the payment in full.",
};
const negativeDecision: Decision = {
  question: "What does a negative request refund?",
  options: "Nothing, or an error. The plan assumes nothing, so the function stays total.",
};
const reviewDecision: Decision = {
  question: "Does the written plan match what refunds must do?",
  options: "Matches my intent, or change it.",
  answer: "Matches my intent.",
};

const decisionLine = ({ question, options, answer }: Decision) => `- **${question}** ${options}${answer === undefined ? "" : ` **Answer:** ${answer}`}`;

interface PlanStage { status: "draft" | "ready to prove"; decisions: Decision[]; commit?: string }

function planPage({ status, decisions, commit }: PlanStage): string {
  const description = "Returns how much to refund, never more than was paid and never negative.";
  const summary = `Status: ${status}

# \`refundAmount\` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Status Trial | \`TypeScript\`, \`LemmaScript\` |

# Summary

- **What it does:** ${description}
- **Entrypoints:**
  - \`refundAmount\`: ${description}

[Module](__plan__.md) · [Research](../../research/refunds/refund_amount.md) · [Proof strategy](../../research/refunds/refund_amount.md#proof-strategy) · [Source](../../src/refunds.ts)

**Conditions and security:** The caller supplies both amounts. The function changes nothing else.

## Decisions

${decisions.map(decisionLine).join("\n")}

# Entrypoints
`;
  if (commit === undefined) {
    return `${summary}
## 1. \`refundAmount\`

- **Description:** ${description}

### Formal Spec

Not written yet

### Invariants

Not written yet

# Glossary

Not written yet
`;
  }
  const functionLink = permalink(commit, "src/refunds.ts", signatureLine, functionEnd);
  const contractLink = permalink(commit, "src/refunds.ts", 1, signatureLine);
  const contract = (keep?: string) => `[\`refunds.ts:1-${signatureLine}\`](${contractLink})

\`\`\`typescript
${specifiedSource.split("\n").slice(0, signatureLine).filter(line => keep === undefined || !line.startsWith("// ") || line === `// ${keep}`).join("\n")}
\`\`\``;
  const scenario = (title: string, tags: string, given: string, when: string, then: string) => `<details>
<summary>Scenario: ${title}</summary>

\`\`\`gherkin
${tags}
Scenario: ${title}
  Given ${given}
  When  ${when}
  Then  ${then}
\`\`\`

</details>`;
  const invariant = (sentence: string, diagram: string, caption: string, scenarios: string[]) => `<details>
<summary>${sentence}</summary>

\`\`\`mermaid
${diagram}
\`\`\`

**Caption:** ${caption}

**Formal spec**

${contract(sentence)}

**Tests**

${scenarios.join("\n\n")}

</details>`;
  return `${summary}
## 1. [\`refundAmount\`](${functionLink})

- **Description:** ${description}

### Formal Spec

<details>
<summary>Formal spec</summary>

${contract()}

</details>

### Invariants

${invariant(invariantBound, `flowchart LR
    A["Requested"] --> B{"Within the payment?"}
    B -->|Above| C["The payment"]
    B -->|Negative| D["Nothing"]`, "Whatever is requested, the refund stays between nothing and the payment.", [
    scenario("a request above the payment", "@test @proved @spotCapped", "a payment of 100", "150 is requested", "100 is refunded"),
    scenario("a negative request", "@test @proved @spotNegative", "a payment of 100", "-5 is requested", "nothing is refunded"),
    scenario("refunding more than was paid", "@test @refuted @refuteOverRefund", "a payment of 100", "150 is requested", "refunding 150 is rejected"),
  ])}

${invariant(invariantFull, `flowchart LR
    A["Requested 30"] --> B["Paid 100"]
    B --> C["Refund 30"]`, "A request the payment covers comes back unchanged.", [
    scenario("a request within the payment", "@test @proved @spotWithin", "a payment of 100", "30 is requested", "30 is refunded"),
    scenario("a request of exactly the payment", "@test @proved @spotFull", "a payment of 100", "100 is requested", "100 is refunded"),
    scenario("a request of nothing", "@test @proved @spotZero", "a payment of 100", "0 is requested", "nothing is refunded"),
  ])}

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Money

**Payment**:
What the customer paid, in whole cents.
_Avoid_: balance

**Request**:
The amount the customer asks to get back.
_Avoid_: claim

## Relationships

- The caller supplies the payment and the request, and pays out the result.

## Flagged ambiguities

- Amounts are whole numbers of cents.

## Trusted Computing Base

**Translation** *(assumed)*:
LemmaScript translates whole-number comparisons faithfully for these inputs. → [refundAmount](${functionLink})

</details>
`;
}

interface ResearchStage { backend?: string; review?: boolean; attack?: string; commit?: string }

function researchPage({ backend, review, attack, commit }: ResearchStage): string {
  const reference = commit === undefined ? "" : ` · [\`refundAmount\` at the reference revision](${permalink(commit, "src/refunds.ts", signatureLine, functionEnd)})`;
  const sections = [`# \`refundAmount\`: evidence and limits

[Module](__research__.md) · [Plan](../../plans/refunds/refund_amount.md) · [Invariants](../../plans/refunds/refund_amount.md#invariants)

[Current implementation](../../src/refunds.ts)${reference}

## Observations

The checkout page caps the refund field at the payment, and \`src/refunds.test.ts\` covers one partial refund.`];
  if (backend !== undefined) {
    sections.push(`## Proof strategy

LemmaScript proves the contract on \`src/refunds.ts\` in place. SPOTs in \`src/refunds.test.ts\` pin exact answers, and one refuted SPOT must not prove.

Backend choice, from \`pdd-kit tool backend src/refunds.ts\`:

\`\`\`text
${backend.trim()}
\`\`\`

**Trust boundary:** The caller supplies both amounts.`);
  }
  if (review === true) {
    sections.push(`## Review

Round 1: both reviewers approved the contracts, ran the check themselves and found no clause the SPOTs leave unpinned.`);
  }
  if (attack !== undefined) {
    sections.push(`## Attacks

Round 1: the attacker ran the prove command, the report and the inputs the proof treats as special (0, a negative request, 2**53) in node. Nothing broke the proof.

\`\`\`text
${attack.trim()}
\`\`\``);
  }
  return `${sections.join("\n\n")}\n`;
}

const indexes = {
  "plans/__plan__.md": `# pdd-status-trial: plans

The trial project decides how much money goes back to a customer.

[Research](../research/__research__.md)

## Modules

- [refunds](refunds/__plan__.md)
`,
  "plans/refunds/__plan__.md": `# refunds: plans

Computes refund amounts.

[Parent](../__plan__.md) · [Research](../../research/refunds/__research__.md)

## Operations

- [\`refundAmount\`](refund_amount.md)
`,
  "research/__research__.md": `# pdd-status-trial: research

The trial project decides how much money goes back to a customer.

[Plans](../plans/__plan__.md)

## Modules

- [refunds](refunds/__research__.md)
`,
  "research/refunds/__research__.md": `# refunds: research

Computes refund amounts.

[Parent](../__research__.md) · [Plans](../../plans/refunds/__plan__.md)

## Operations

- [\`refundAmount\`](refund_amount.md)
`,
};

function workflow() {
  const version = run(git, ["-C", dirname(pddKitEntry), "describe", "--tags", "--abbrev=0", "--match", "[0-9]*.[0-9]*.[0-9]*", "--exclude", "*-*"]).out.trim();
  if (!isReleaseTag(version)) stop("The trial workflow needs a PDD Kit release tag. Fetch the repository's tags first.");
  return `name: verify
on: [push, pull_request]
permissions:
  contents: read
jobs:
  proof:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: node --test src/refunds.test.ts
      - name: Install PDD Kit and the pinned proof tools
        run: |
          curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/${version}/scripts/install.sh -o "$RUNNER_TEMP/install.sh"
          bash "$RUNNER_TEMP/install.sh" --minimal --version ${version}
          "$HOME/.local/bin/pdd-kit" tool lemmascript install
          "$HOME/.local/bin/pdd-kit" tool lemmascript ready
          "$HOME/.local/bin/pdd-kit" tool lemmascript trust-gate --check
      - run: node .github/pdd-kit/trust-gate.mjs lemmascript ${unit.join(" ")}
`;
}

function mutate(kind: "spec" | "code", inputs: readonly string[]): string | undefined {
  if (skipMutation) return undefined;
  const out = join(scratch, `mutation-${kind}.json`);
  pddKit("lemmascript", "mutate", "--kind", kind, "--work", join(scratch, `work-${kind}`), "--out", out, ...inputs.flatMap(input => ["--input", input]), "src/refunds.ts");
  return out;
}

async function main() {
  for (const folder of [root, scratch]) {
    if (!existsSync(folder) || readdirSync(folder).length === 0) continue;
    if (!force) throw new Error(`${folder} already holds files: pass --force to start it again`);
    rmSync(folder, { recursive: true, force: true });
  }
  mkdirSync(root, { recursive: true });
  mkdirSync(scratch, { recursive: true });

  step("The project before planning");
  run(git, ["init", "-q", "-b", "main"]);
  write("package.json", `${JSON.stringify({ name: "pdd-status-trial", version: "0.0.0", private: true, type: "module", scripts: { test: "node --test src/" } }, null, 2)}\n`);
  write("tsconfig.json", `${JSON.stringify({ compilerOptions: { target: "ES2022", module: "NodeNext", strict: true, noEmit: true, allowImportingTsExtensions: true }, include: ["src"] }, null, 2)}\n`);
  write(".gitignore", ".lake/\n.pdd-kit/vendor/\nnode_modules/\nlake-manifest.json\n");
  write("src/refunds.ts", plainSource);
  write("src/refunds.test.ts", plainTests);
  commit("start: the project before planning");

  step("plan.intent: what it should do");
  record("plan.intent");
  write(`plans/${key}.md`, planPage({ status: "draft", decisions: [intentDecision, negativeDecision] }));
  write(`research/${key}.md`, researchPage({}));
  for (const [path, text] of Object.entries(indexes)) write(path, text);
  commit("plan.intent: decisions and observations");

  step("plan.backend: how to check it, and its setup");
  const backend = pddKit("backend", "src/refunds.ts").out;
  record("plan.backend", "--backend", "lemmascript");
  recordSetup("setup.install");
  write("lean-toolchain", lscPin.lean);
  write("lakefile.lean", lakefile([]));
  pddKit("lemmascript", "install");
  recordSetup("setup.connect");
  commit("setup.connect: the Lake package beside package.json");
  pddKit("lemmascript", "ready");
  write(`research/${key}.md`, researchPage({ backend }));
  commit("plan.backend: the backend choice in the research");

  step("plan.spec: contracts and SPOTs");
  record("plan.spec");
  write("src/refunds.ts", specifiedSource);
  write("src/refunds.test.ts", spotTests);
  write("src/refunds.test.proof.lean", testProof);
  write("lakefile.lean", lakefile(specRoots));
  for (const file of unit) await lscGen(file);
  commit("plan.spec: contracts on refundAmount, SPOTs and the generated Lean");

  step("plan.check: the contracts type-check, the SPOTs follow, mutants die");
  record("plan.check");
  pddKit("lemmascript", "report", ...unit);
  const specReport = mutate("spec", ["src/refunds.test.ts", "src/refunds.test.proof.lean"]);
  const verdict = specReport === undefined ? "mutation skipped" : run(thisNode, [pddKitEntry, "tool", "lemmascript", "spec-quality", "--unit", "refunds", "--report", specReport, "--spec", "src/refunds.ts", "--spot", "src/refunds.test.ts", "--scratch", scratch, "--out", join(scratch, "spec-quality.json")], { allowFailure: true }).status === 0 ? "spec-quality PASS" : "spec-quality FAIL";
  commit(`plan.check: the SPOTs follow from the contracts, ${verdict} (reports in the scratch folder)`);

  step("plan.review: reviewers agree with the contracts");
  record("plan.review", "--try", "1");
  write(`research/${key}.md`, researchPage({ backend, review: true }));
  commit("plan.review: round 1 verdicts in the research");

  step("plan.write: the plan for you to read");
  const pinned = head();
  record("plan.write");
  write(`plans/${key}.md`, planPage({ status: "draft", decisions: [intentDecision, negativeDecision], commit: pinned }));
  write(`research/${key}.md`, researchPage({ backend, review: true, commit: pinned }));
  pddKit("plan", "check", `plans/${key}.md`);
  commit("plan.write: the plan with its pinned contracts, invariants and glossary");

  step("plan.intent-review: you check the plan");
  record("plan.intent-review");
  write(`plans/${key}.md`, planPage({ status: "draft", decisions: [intentDecision, negativeDecision, { ...reviewDecision, answer: undefined }], commit: pinned }));
  commit("plan.intent-review: the review question on the plan");

  step("plan.ready: ready to prove");
  write(`plans/${key}.md`, planPage({ status: "ready to prove", decisions: [intentDecision, { ...negativeDecision, answer: "Nothing." }, reviewDecision], commit: pinned }));
  pddKit("plan", "check", `plans/${key}.md`);
  record("plan.ready");
  commit("plan.ready: Status: ready to prove");

  step("approved: you approve the plan");
  record("approved");
  commit("approved: no files change");

  step("prove.implement: the code and its proof");
  record("prove.implement");
  write("src/refunds.proof.lean", proof);
  write("lakefile.lean", lakefile(proofRoots));
  commit("prove.implement: the Lean proofs of refundAmount and its SPOTs");

  step("prove.attack: security testing");
  record("prove.attack", "--try", "1");
  const report = pddKit("lemmascript", "report", ...unit, "--axioms").out;
  mutate("code", ["src/refunds.proof.lean", "src/refunds.test.ts", "src/refunds.test.proof.lean"]);
  write(`research/${key}.md`, researchPage({ backend, review: true, commit: pinned, attack: report.split("\n").filter(line => /^(proven|refuted|NO PROOF|WARNING|UNPROVEN|axioms|trust)/i.test(line)).join("\n") || "report found nothing to flag" }));
  commit("prove.attack: round 1 in the research");

  step("proved: the trust gate passes on the files as they are, and both reviewers pass the round");
  pddKit("lemmascript", "trust", ...unit);
  record("proved");
  commit("proved: the trust gate's receipt is current and round 1 passed");

  step("ship.build: the proof in the build");
  record("ship.build");
  write("package.json", `${JSON.stringify({ name: "pdd-status-trial", version: "0.0.0", private: true, type: "module", scripts: { test: "node --test src/", verify: `pdd-kit tool lemmascript trust ${unit.join(" ")}` } }, null, 2)}\n`);
  commit("ship.build: npm run verify proves the unit");

  step("ship.ci: the proof in CI");
  record("ship.ci");
  pddKit("lemmascript", "trust-gate");
  write(".github/workflows/verify.yml", workflow());
  commit("ship.ci: the trust gate and the workflow");

  step("ship.done: CI checks the proof");
  pddKit("lemmascript", "trust-gate", "--check");
  commit("ship.done: recorded by trust-gate --check");

  console.log("\n== The files each step wrote\n");
  console.log(run(git, ["log", "--reverse", "--format=%n%s", "--name-status"]).out.trim().replace(/^ {2}\$.*\n/gm, ""));
  console.log(`\nProject: ${root}\nScratch (mutation reports): ${scratch}\nOpen the panel: cd ${root} && pdd-kit tool progress watch`);
}

try {
  await main();
} catch (error) {
  console.error(`\npdd-status-trial stopped: ${(error as Error).message}`);
  process.exit(1);
}
