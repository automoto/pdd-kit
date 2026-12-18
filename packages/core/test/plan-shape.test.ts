import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { devNull } from "node:os";
import { mkdir, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join, sep } from "node:path";
import { test } from "node:test";

import { palSource } from "../src/backends/pulse-c/sources.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { checkPlan, planCheckMessage, planFails } from "../src/plans/plan-check.ts";
import { inPlanTree, planTestProblems } from "../src/plans/plan-tests.ts";
import { planShapeMessage, planShapeProblems, planTests, shapeProblemKinds, type ShapeProblem } from "../src/plans/plan-shape.ts";
import { withToolSource } from "./support/tool-source.ts";
import { needsNativeAddon } from "./support/native-addon.ts";
import { repoRoot } from "./support/repo.ts";

// The product owner's plan format (December 2026): after the title, `# Summary`, two bullets; `# Entrypoints`, each
// entrypoint a numbered `## 1. …` heading, its one-sentence Description, its `### Formal Spec` and `### Formal Model`
// folds, then `### Invariants`: one fold each, titled with the invariant's sentence and folded completely, holding
// **Formal spec** (the entrypoint's whole contract, then the helper contracts and spec it uses) and **Formal model** as
// they apply, then **Tests** (one disclosure per Gherkin scenario, whose tags carry the evidence and the test's own
// name); and `# Glossary`, one fold in its format. The comment above each promising clause is an invariant's sentence,
// word for word.
// The owner's words: "each entrypoint and list all invariants for that entrypoint immediately. get rid of the per
// entrypoint diagram and make each invariant group (gherkin, formal spec, formal model) foldable", and "once you have
// the fold per invariant you don't need nested folds", "formal specs is showed before the tests gherkin view", "the
// progressive annotations of the formal spec to have the same text (map to the stated invariants text instead of
// creating new text)", and a member's additions "can be across the entire intent artifact". Every link to code names
// its commit, since A code host opens a repository-relative link at the default branch.

const commit = "4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d";
/** A permalink to a file of the loan repository at the commit the plan quotes. */
const at = (path: string) => `https://github.com/example/loans/blob/${commit}/${path}`;

const entrypoint = [
  "```rust",
  "pub fn renew_loan(loan: &mut Loan, today: Day) -> (r: Result<(), RenewError>)",
  "    requires",
  "        // the loan is on file",
  "        old(loan).on_file(),",
  "    ensures",
  "        // A loan that isn't overdue is due 14 days later",
  "        renew_post(*old(loan), *loan, today, r),",
  "```",
].join("\n");

const formalSpec = (opening = entrypoint, label = "Formal spec") => [
  `**${label}**`,
  "",
  `[\`src/loans.rs:12-20\`](${at("src/loans.rs")}#L12-L20)`,
  "",
  opening,
  "",
  `[\`spec/loans.rs:3-6\`](${at("spec/loans.rs")}#L3-L6)`,
  "",
  "```rust",
  "pub open spec fn renew_post(before: Loan, after: Loan, today: Day, r: Result<(), RenewError>) -> bool {",
  "    &&& r is Ok ==> after.due == before.due + 14",
  "}",
  "```",
].join("\n");

/** The model's lines the plan quotes, annotated with the invariant they state. */
const modelLines = [
  `[\`RenewQueue.tla:20-24\`](${at("models/tla/RenewQueue.tla")}#L20-L24)`,
  "",
  "```tla",
  "\\* Two workers never apply the same renewal twice",
  "AppliedOnce == \\A r \\in Renewals : applied[r] <= 1",
  "```",
].join("\n");

const formalModel = `**Formal model**\n\n${modelLines}`;

const proved = [
  "```gherkin",
  "@test @proved @spot_renew_on_day_3",
  "Scenario: a loan due on day 10 renewed on day 3 is due on day 24",
  "  Given a loan due on day 10",
  "  When  renew_loan runs on day 3",
  "  Then  the loan is due on day 24",
  "",
  "@test @proved @spot_overdue_refused",
  "Scenario: an overdue loan is refused and stays due on day 10",
  "  Given a loan due on day 10",
  "  When  renew_loan runs on day 11",
  "  Then  it returns Overdue and the loan stays due on day 10",
  "```",
].join("\n");

const diagram = [
  "```mermaid",
  "---",
  "title: A member renews a loan due on day 10, on day 3",
  "---",
  "stateDiagram-v2",
  "    state \"Checking the loan\" as Checking",
  "    [*] --> Checking: the member asks to renew",
  "    Checking --> [*]: due on day 24",
  "```",
  "",
  "**Caption:** A member renews a loan due on day 10, on day 3: the loan is checked, then due on day 24.",
].join("\n");

/** A small captioned diagram, as an invariant's fold opens with: any diagram that shows its rule. */
const sketch = (caption: string) => [
  "```mermaid",
  "sequenceDiagram",
  "    participant Member",
  "    participant Service",
  "    Member->>Service: renew loan l-1",
  "    Service-->>Member: one answer",
  "```",
  "",
  `**Caption:** ${caption}`,
].join("\n");

/** An invariant's fold as a Markdown file writes it: its title in `<summary>`, then what it holds. */
/** A scenario's disclosure as a Markdown file writes it: `Scenario: <name>` in its `<summary>`, then its Gherkin. */
const disclosure = (gherkin: string) => {
  const name = /^\s*Scenario:\s*(.*)$/m.exec(gherkin)?.[1]?.trim() ?? "";
  return ["<details>", `<summary>Scenario: ${name}</summary>`, "", "```gherkin", gherkin, "```", "", "</details>"].join("\n");
};

/** Each Gherkin block after a fold's "**Tests**" label, written as one disclosure per scenario, as the plan's shape asks. */
const disclosed = (body: string) => {
  const at = body.indexOf("**Tests**");
  if (at < 0) return body;
  return body.slice(0, at) + body.slice(at).replace(/(<\/summary>\s*)?```gherkin\n([^]*?)\n```/g, (whole, summary: string | undefined, gherkin: string) => {
    if (summary) return whole;
    const scenarios: string[] = [];
    let current: string[] = [];
    let opened = false;
    for (const line of gherkin.split("\n")) {
      if ((/^\s*@/.test(line) || /^\s*Scenario:/.test(line)) && opened) {
        scenarios.push(current.join("\n").replace(/\n+$/, ""));
        current = [];
        opened = false;
      }
      if (/^\s*Scenario:/.test(line)) opened = true;
      current.push(line);
    }
    if (current.some(line => line.trim())) scenarios.push(current.join("\n").replace(/\n+$/, ""));
    return scenarios.map(disclosure).join("\n\n");
  });
};

const fold = (title: string, ...body: string[]) =>
  ["<details>", `<summary>${title}</summary>`, "", disclosed(body.join("\n\n")), "", "</details>"].join("\n");

const titles = {
  spec: "A loan that isn't overdue is due 14 days later",
  model: "Two workers never apply the same renewal twice",
  unit: "The renewal email is sent once",
  browser: "The loan page shows the new due date after a renewal",
};

/** The entrypoint's own fold: its whole contract, every promise annotated with the sentence of its invariant. */
const entrypointSpec = (contract = entrypoint, title = "Formal spec") =>
  fold(title, `[\`src/loans.rs:12-20\`](${at("src/loans.rs")}#L12-L20)`, contract);

/** The entrypoint's model fold, its invariants annotated. */
const entrypointModel = (lines = modelLines) => fold("Formal model", lines);

/** The renewal invariant's fold, its formal spec and its tests as given. */
const spec = (group = formalSpec(), tests = proved) =>
  fold(titles.spec, diagram, group, "**Tests**", tests);

const parts = {
  summary: [
    "- **What it does:** a member renews a loan, which moves its due date.",
    "- **Entrypoints:**",
    "  - `POST /loans/{id}/renew` → `renew_loan`: The loan page asks to renew a loan.",
  ].join("\n"),
  /** The entrypoint's Description, right under its heading, which the Summary repeats word for word. */
  description: "- **Description:** The loan page asks to renew a loan.",
  /** The entrypoint's own folds, right under its heading. */
  top: `${entrypointSpec()}\n\n${entrypointModel()}`,
  /** What a member adds under the entrypoint's heading: nothing, in the plan's shape. */
  entry: "",
  spec: [spec(), "", "Still open: which day counts as overdue? Until someone answers, the plan assumes the day after the due day."].join("\n"),
  model: fold(titles.model, sketch("Workers w-1 and w-2 both take renewal r-1, and it is applied once."), formalModel, "**Tests**", [
    "```gherkin",
    "@test @checked @AppliedOnce",
    "Scenario: two workers take the same renewal",
    "  Given renewal r-1 is queued",
    "  When  workers w-1 and w-2 both take it",
    "  Then  r-1 is applied once",
    "```",
  ].join("\n")),
  unit: fold(titles.unit, sketch("One renewal of loan l-1 sends ana@example.com one email."), "**Tests**", [
    "```gherkin",
    "@integration @planned",
    "Scenario: one renewal sends one email",
    "  Given a loan due on day 10 for ana@example.com",
    "  When  the member renews it twice in one second",
    "  Then  ana@example.com gets one email",
    "```",
  ].join("\n")),
  browser: fold(titles.browser, sketch("The member clicks Renew on day 3, and the page shows due on day 24."), "**Tests**", [
    "```gherkin",
    "@agent-browser @planned",
    "Scenario: renewing on the loan page shows day 24",
    "  Given the loan page shows a loan due on day 10",
    "  When  the member clicks Renew on day 3",
    "  Then  the page shows due on day 24",
    "```",
    "",
    "```mermaid",
    "sequenceDiagram",
    "    participant Member",
    "    participant Page as Loan page",
    "    Member->>Page: click Renew",
    "    Page-->>Member: shows due on day 24",
    "```",
    "",
    "**Caption:** The member clicks Renew, and the loan page shows due on day 24.",
  ].join("\n")),
  glossary: [
    "<details>",
    "<summary>Glossary</summary>",
    "",
    "Shared vocabulary for humans and agents.",
    "",
    "## Loans",
    "",
    "**Loan**:",
    "One book lent to one **member**, due on a day such as day 24.",
    "_Avoid_: borrowing, checkout",
    "",
    "**`renew_post`**:",
    "The result of a **renewal**: a loan due on day 10 and renewed on day 3 is due on day 24.",
    "",
    "## Checking",
    "",
    "**Invariant**:",
    "A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.",
    "_Avoid_: property, guarantee, promise",
    "",
    "**Test**:",
    "One concrete example of an **invariant**, with real values.",
    "_Avoid_: SPOT",
    "",
    "## Relationships",
    "",
    "- A **member** has many **loans**; each **loan** is renewed at most once a day.",
    "",
    "## Flagged ambiguities",
    "",
    "- \"Due\" meant both the day and the hour. Settled: a **loan** is due on a day.",
    "",
    "## Trusted Computing Base",
    "",
    "**Mailer** *(assumed)*:",
    `Sends one email for each call it gets, to the address it is given. → [\`src/mailer.rs:4-9\`](${at("src/mailer.rs")}#L4-L9)`,
    "",
    "</details>",
  ].join("\n"),
};

/** An entrypoint's own folds, each under its subsection: "Formal spec" under `### Formal Spec`, "Formal model" under `### Formal Model`. */
const subsections = (top: string) => top
  .replace(/(<details>\n<summary>Formal specs?(?: of [^<]*)?<\/summary>)/, "### Formal Spec\n\n$1")
  .replace(/(<details>\n<summary>Formal models?(?: of [^<]*)?<\/summary>)/, "### Formal Model\n\n$1");

const plan = (change: Partial<typeof parts> = {}) => {
  const p = { ...parts, ...change };
  return [
    "# Loan Renewal Specification",
    "",
    "| Author(s) | Tags |",
    "| --- | --- |",
    "| ana | `loans`, `renewal` |",
    "",
    "# Summary",
    "",
    p.summary,
    "",
    "# Entrypoints",
    "",
    `## 1. \`POST /loans/{id}/renew\` → [\`renew_loan\`](${at("src/loans.rs")}#L12-L40)`,
    "",
    ...p.description ? [p.description, ""] : [],
    // The entrypoint's own folds under their subsections, then its invariants under theirs.
    ...p.top ? [subsections(p.top), ""] : [],
    "### Invariants",
    "",
    ...p.entry ? [p.entry, ""] : [],
    p.spec,
    "",
    p.model,
    "",
    p.unit,
    "",
    p.browser,
    "",
    "# Glossary",
    "",
    p.glossary,
    "",
  ].join("\n");
};

/** What the plan breaks, as heading and problem, with what the check found when it names something. */
async function problems(markdown: string): Promise<Omit<ShapeProblem, "expected" | "entrypoints">[]> {
  const { problems: found, unread } = await planShapeProblems(markdown);
  assert.deepEqual(unread, [], "every language's tool was read");
  return found.map(({ at: where, problem, found: what }) => what === undefined ? { at: where, problem } : { at: where, problem, found: what });
}

const atSpec = titles.spec;
const atTop = "Formal spec";

/** The plan's parts for a renewal contract: the entrypoint's own fold and the invariant's fold, both quoting it. */
const renewing = (contract: string, label = "Formal spec", title = "Formal spec") =>
  ({ top: `${entrypointSpec(contract, title)}\n\n${entrypointModel()}`, spec: spec(formalSpec(contract, label)) });
const atEntry = "`POST /loans/{id}/renew` → `renew_loan`";

/** The loan plan's repository: the code and spec its folds link, the model, and its two tests in a file of their own. */
async function loanRepository(files: Record<string, string> = {}): Promise<string> {
  const dir = temporary("plan-tests-");
  const written: Record<string, string> = {
    "src/loans.rs": entrypoint.replace(/^```rust\n|\n```$/g, "").concat("\n{\n    unimplemented!()\n}\n"),
    "spec/loans.rs": "pub open spec fn renew_post(before: Loan, after: Loan, today: Day, r: Result<(), RenewError>) -> bool {\n    true\n}\n",
    "models/tla/RenewQueue.tla": "---- MODULE RenewQueue ----\nAppliedOnce == \\A r \\in Renewals : applied[r] <= 1\n====\n",
    "tests/loans.rs": [
      "verus! {",
      "/// pdd_spot: a loan due on day 10 renewed on day 3 is due on day 24.",
      "proof fn spot_renew_on_day_3() {}",
      "",
      "proof fn spot_overdue_refused() {}",
      "}",
      "",
    ].join("\n"),
    ...files,
  };
  for (const [path, text] of Object.entries(written)) {
    await mkdir(join(dir, dirname(path)), { recursive: true });
    await writeFile(join(dir, path), text);
  }
  return dir;
}

/** What the plan's tests break in the repository `files` make, beside the loan plan's own. */
async function testProblems(markdown: string, files: Record<string, string> = {}) {
  const dir = await loanRepository(files);
  try {
    const { problems: found, unread } = await planTestProblems(markdown, { repo: dir, planDir: dir });
    assert.equal(unread, undefined);
    return found;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("a plan in create-plan-artifact's shape passes both checks", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan()), []);
  const check = await checkPlan(plan());
  assert.equal(planFails(check), false, planCheckMessage(check));
});

const operation = (change: Partial<typeof parts> = {}) => `Status: draft\n\n${plan(change)}`
  .replace("# Entrypoints", "## Decisions\n\n- **Due date.** **Answer:** Allow renewal on the due day.\n\n# Entrypoints");

test("an operation can use its module's and its parent's glossaries without losing the checks on terms and trust", { skip: needsNativeAddon }, async t => {
  const repo = await loanRepository({
    "plans/glossary.md": `# Glossary\n\n${glossaryCard}`,
    "plans/Loans/terms.md": `# Glossary\n\n${parts.glossary}`,
  });
  t.after(() => rm(repo, { recursive: true, force: true }));
  const planDir = join(repo, "plans", "Loans");
  const tests = { repo, planDir, planPath: join(planDir, "renew.md") };
  const page = operation({ glossary: "[Glossary](terms.md)\n[Glossary](../glossary.md)" });
  const check = (text: string) => checkPlan(text, undefined, { tests });
  const result = await check(page);
  assert.equal(planFails(result), false, planCheckMessage(result));
  assert.deepEqual((await check(page.replace("[Glossary](terms.md)\n", ""))).misses.map(miss => miss.name), ["renew_post"]);
  await writeFile(join(planDir, "terms.md"), `# Glossary\n\n${parts.glossary.replace(commit, "main")}`);
  assert.ok((await check(page)).shape.some(({ problem }) => problem === "link-ref"));
  assert.equal(planFails(await check(operation())), false);
  assert.equal(planFails(await check(operation().replace("Status: draft", "Status: unknown"))), true);
  const another = operation().replace("# Glossary", "## 2. Other\n\n# Glossary");
  assert.ok((await check(another)).shape.some(({ problem }) => problem === "operation"));
  assert.ok((await check(operation().replace("## Decisions", ""))).shape.some(({ problem }) => problem === "operation"));
});

test("quoted headings in the plan and shared definitions do not start a glossary", { skip: needsNativeAddon }, async t => {
  const repo = await loanRepository({ "plans/glossary.md": `# Glossary\n\n${parts.glossary}` });
  t.after(() => rm(repo, { recursive: true, force: true }));
  const planDir = join(repo, "plans");
  const tests = { repo, planDir, planPath: join(planDir, "renew.md") };
  const glossary = "[Glossary](glossary.md)";
  const example = "# Glossary\n[Glossary](missing.md)";
  for (const quoted of ["# Glossary", example]) {
    const summary = `${parts.summary}\n\n\`\`\`wireframe\n${quoted}\n\`\`\`\n\n**Caption:** An example heading.`;
    const result = await checkPlan(operation({ summary, glossary }), undefined, { tests });
    assert.equal(planFails(result), false, planCheckMessage(result));
  }
  for (const quoted of [`~~~~markdown\n${example}\n~~~~`, fold("Example", example)]) {
    await writeFile(join(planDir, "glossary.md"), `${quoted}\n\n# Glossary\n\n${parts.glossary}`);
    const result = await checkPlan(operation({ glossary }), undefined, { tests });
    assert.equal(planFails(result), false, planCheckMessage(result));
  }
});

test("a relative plan path outside the named repository is not one of its operations", () => {
  assert.equal(inPlanTree({ repo: join(repoRoot, "packages"), planPath: "plans/renew.md" }), false);
});

test("a shared glossary cannot come from outside plans or through a link", { skip: needsNativeAddon }, async t => {
  const repo = await loanRepository({ "outside.md": `# Glossary\n\n${parts.glossary}` });
  t.after(() => rm(repo, { recursive: true, force: true }));
  const planDir = join(repo, "plans");
  await mkdir(planDir);
  const tests = { repo, planDir, planPath: join(planDir, "renew.md") };
  const paths = ["../outside.md", "missing.md", "%2e%2e/outside.md"];
  if (process.platform !== "win32") {
    await symlink(join(repo, "outside.md"), join(planDir, "terms.md"));
    paths.push("terms.md");
  }
  for (const path of paths) {
    const result = await checkPlan(operation({ glossary: `[Glossary](${path})` }), undefined, { tests });
    assert.ok(result.shape.some(({ problem }) => problem === "glossary-link"), path);
    assert.ok(planCheckMessage(result).includes(path));
  }
});

test("a shared test file needs one scenario per test across the operations, not a copy in every page", { skip: needsNativeAddon }, async t => {
  const renew = operation({ spec: spec(formalSpec(), proved.replace(/\n@test @proved @spot_overdue_refused[^]*/, "\n```")) });
  const refuse = operation({ spec: spec(formalSpec(), proved.replace(/@test @proved @spot_renew[^]*?@spot_overdue_refused/, "@test @proved @spot_overdue_refused")) })
    .replaceAll("renew_loan", "refuse_loan");
  const repo = await loanRepository({ "plans/Loans/renew.md": renew, "plans/Overdue/refuse.md": refuse });
  t.after(() => rm(repo, { recursive: true, force: true }));
  const planDir = join(repo, "plans", "Loans");
  const tests = { repo, planDir, planPath: join(planDir, "renew.md") };
  const check = () => checkPlan(renew, undefined, { tests });
  const result = await check();
  assert.equal(planFails(result), false, planCheckMessage(result));
  await writeFile(join(planDir, "notes.md"), "# Notes\n\n@test @proved @spot_overdue_refused\n");
  await writeFile(join(repo, "plans/Overdue/refuse.md"), refuse.replaceAll("loans.rs", "books.rs").replaceAll("RenewQueue.tla", "BookQueue.tla"));
  assert.deepEqual((await check()).shape, [
    { at: "plan", problem: "test-missing", found: "spot_overdue_refused", expected: "tests/loans.rs:5" },
  ]);
});

test("an operation's uniquely named test identifies its tests file even when another file repeats a test name", { skip: needsNativeAddon }, async t => {
  const repo = await loanRepository({
    "tests/holds.rs": "verus! {\nproof fn spot_overdue_refused() {}\nproof fn spot_hold_expires() {}\n}\n",
    "tests/loans.rs": "verus! {\nproof fn spot_renew_on_day_3() {}\nproof fn spot_overdue_refused() {}\nproof fn spot_renew_twice() {}\n}\n",
  });
  t.after(() => rm(repo, { recursive: true, force: true }));
  const planDir = join(repo, "plans", "Loans");
  const tests = { repo, planDir, planPath: join(planDir, "renew.md") };
  const result = await checkPlan(operation(), undefined, { tests });
  assert.deepEqual(result.shape, [
    { at: "plan", problem: "test-missing", found: "spot_renew_twice", expected: "tests/loans.rs:4" },
  ]);
});

test("an operation's named model property identifies the module that owns a repeated SPOT name", { skip: needsNativeAddon }, async t => {
  const repo = await loanRepository({
    "models/RenewCases.tla": "RefutedAppliedTwice == FALSE\nSpotSpecAcceptsGood == TRUE\n",
    "models/HoldCases.tla": "SpotSpecAcceptsGood == TRUE\nSpotHoldExpires == TRUE\n",
  });
  t.after(() => rm(repo, { recursive: true, force: true }));
  const planDir = join(repo, "plans", "Loans");
  const tests = { repo, planDir, planPath: join(planDir, "renew.md") };
  const refuted = disclosure("@test @refuted @RefutedAppliedTwice\nScenario: a renewal is applied twice\n  Given renewal r-1\n  When  it is applied twice\n  Then  TLC rejects the trace");
  const model = parts.model.replace("@AppliedOnce", "@SpotSpecAcceptsGood").replace("**Tests**", `**Tests**\n\n${refuted}`);
  const result = await checkPlan(operation({ model }), undefined, { tests });
  assert.equal(planFails(result), false, planCheckMessage(result));
});

test("a draft, a proposed entrypoint, an open question, a stub still to prove and a contract on two entrypoints all pass", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan({ spec: fold(titles.spec, "Not written yet.") })), []);
  const proposed = entrypoint.replace(/ {4}requires[^]*```$/, "```").replace("```rust\n", "```rust\n// proposed\n");
  assert.deepEqual(await problems(plan(renewing(proposed))), []);
  const open = spec(`Still open: does a renewal on the due day count? Until someone answers, the plan assumes it does.\n\n${formalSpec()}`);
  assert.deepEqual(await problems(plan({ spec: open })), []);
  const stub = entrypoint.replace("```rust\n", "```rust\n#[verifier::external_body]\n");
  assert.deepEqual(await problems(plan(renewing(stub))), []);
  const second = `\n\n[\`src/loans.rs:40-44\`](${at("src/loans.rs")}#L40-L44)\n\n\`\`\`rust\npub fn return_loan(loan: &mut Loan) -> (r: bool)\n    ensures\n        loan.returned(),\n\`\`\``;
  const plural = plan(renewing(entrypoint + second, "Formal specs"))
    .replace(`→ [\`renew_loan\`](${at("src/loans.rs")}#L12-L40)`, `→ [\`renew_loan\`](${at("src/loans.rs")}#L12-L40), \`return_loan\``)
    .replace("→ `renew_loan`: The loan page", "→ `renew_loan`, `return_loan`: The loan page");
  assert.deepEqual(await problems(plural), []);
});

test("a section out of the shape, or missing, is refused", { skip: needsNativeAddon }, async () => {
  const numbered = plan().replace("# Summary", "# 1. Summary");
  assert.deepEqual(await problems(numbered), [
    { at: "plan", problem: "missing", found: "Summary" },
    { at: "1. Summary", problem: "section", found: "# 1. Summary" },
  ]);
  assert.deepEqual(await problems(plan({ entry: "##### Notes" })), [{ at: "Notes", problem: "section", found: "##### Notes" }]);
  const early = plan().replace("# Glossary", "# Glossary-to-move").replace("# Summary", "# Glossary\n\n<details>\n<summary>Glossary</summary>\n\n</details>\n\n# Summary");
  assert.ok((await problems(early)).some(({ problem, found }) => problem === "section" && found === "# Glossary, # Summary, # Entrypoints"));
  // A plan that opens with "# Summary", with no title above it, still reads a later "#" heading as a section of its own,
  // never as the title, so the text under it is never taken for the Glossary's.
  const untitled = plan().replace("# Loan Renewal Specification\n\n", "");
  assert.ok(untitled.startsWith("| Author(s)"));
  assert.deepEqual(await problems(untitled), []);
  assert.deepEqual(await problems(`${untitled}\n# Notes\n\nThe loan desk reads this plan.\n`), [
    { at: "Notes", problem: "section", found: "# Notes" },
  ]);
});

// The owner's rules (December 2026): its invariants follow an entrypoint's heading at once, and a member's additions
// stay anywhere: a captioned figure, or a paragraph labelled **Note:**, which the plan never writes itself.
test("under an entrypoint's heading, a member's captioned figure or labelled note stays, and the plan's own description or code is refused", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan({ entry: diagram })), [], "a captioned figure a member added");
  assert.deepEqual(await problems(plan({ entry: diagram.replace(/\n\n\*\*Caption:\*\*[^]*$/, "") })), [
    { at: atEntry, problem: "caption", found: "the diagram that starts \"stateDiagram-v2\"" },
  ]);
  const note = "**Note:** the loan desk asked for this entrypoint first.";
  assert.deepEqual(await problems(plan({ entry: note })), []);
  assert.deepEqual(await problems(plan({ spec: `${parts.spec}\n\n${note}` })), [], "a note between folds");
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(), `${note}\n\n${proved}`) })), [], "a note inside a fold");
  const paragraph = "`renew_loan` moves the due date 14 days later.";
  assert.deepEqual(await problems(plan({ entry: paragraph })), [{ at: atEntry, problem: "prose", found: paragraph }]);
  assert.deepEqual(await problems(plan({ entry: entrypoint })), [
    { at: atEntry, problem: "code", found: "pub fn renew_loan(loan: &mut Loan, today: Day) -> (r: Result<(), RenewError>)" },
  ]);
  const { problems: found } = await planShapeProblems(plan({ entry: paragraph }));
  assert.match(planShapeMessage(found), /label "`renew_loan` moves the due date 14 days later\." \*\*Note:\*\* if a member wrote it, and keep it where they put it; if the plan wrote it, move its fact into an invariant's title, a Gherkin line or the Glossary/);
});

test("a description or code out of its place in a fold or the Summary is refused", { skip: needsNativeAddon }, async () => {
  const paragraph = "`renew_loan` moves the due date 14 days later.";
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(), `${paragraph}\n\n${proved}`) })), [{ at: atSpec, problem: "prose", found: paragraph }]);
  const snippet = "```rust\nif loan.overdue(today) { return Err(Overdue) }\n```";
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(), `${snippet}\n\n${proved}`) })), [
    { at: atSpec, problem: "code", found: "if loan.overdue(today) { return Err(Overdue) }" },
  ]);
  assert.deepEqual(await problems(plan({ unit: parts.unit.replace("\n\n</details>", "\n\n```sh\ncargo test renewal_email_sent_once\n```\n\n</details>") })), [
    { at: titles.unit, problem: "code", found: "cargo test renewal_email_sent_once" },
  ]);
  assert.deepEqual(await problems(plan({ summary: `${parts.summary}\n\n${entrypoint}` })), [
    { at: "Summary", problem: "code", found: "pub fn renew_loan(loan: &mut Loan, today: Day) -> (r: Result<(), RenewError>)" },
  ]);
});

test("a fold's title is the invariant as one plain sentence of at most 200 characters", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan({ unit: parts.unit.replace(titles.unit, `Invariant: ${titles.unit}`) })), [
    { at: `Invariant: ${titles.unit}`, problem: "invariant-title", found: "label" },
  ]);
  const coded = "The renewal email for `renew_loan` is sent once";
  assert.deepEqual(await problems(plan({ unit: parts.unit.replace(titles.unit, coded) })), [{ at: coded, problem: "invariant-title", found: "markdown" }]);
  const long = `${titles.unit}, ${"and the email names the loan, its book and its new due day ".repeat(4).trim()}`;
  assert.ok([...long].length > 200);
  assert.deepEqual(await problems(plan({ unit: parts.unit.replace(titles.unit, long) })), [{ at: long, problem: "invariant-title", found: String([...long].length) }]);
  const quoted = "The email's subject reads \"Renewed\" &amp; names the book";
  assert.deepEqual(await problems(plan({ unit: parts.unit.replace(titles.unit, quoted) })), [], "a summary's quotes and its escaped ampersand read as plain words");
  assert.deepEqual(await problems(plan({ unit: parts.unit.replace(`<summary>${titles.unit}</summary>`, "<summary></summary>") })), [
    { at: atEntry, problem: "invariant-title", found: "" },
  ]);
});

// Every fold is closed, so a closed one shows its title alone.
test("an invariant's fold is a closed <details>, and holds no fold but its scenarios' disclosures", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan().replace(`<details>\n<summary>${titles.unit}</summary>`, `<details open>\n<summary>${titles.unit}</summary>`)), [
    { at: titles.unit, problem: "fold", found: "<details open>" },
  ]);
  const nested = parts.unit.replace("**Tests**", "<details>\n<summary>See tests</summary>\n\n**Tests**").replace("\n\n</details>", "\n\n</details>\n\n</details>");
  assert.ok((await problems(plan({ unit: nested }))).some(({ problem, found }) => problem === "nested-fold" && found === "See tests"));
});

// The owner's layout (December 2026): "no '8 tests: 8 proved · formal spec in Verus' text, just the invariant
// statement". A fold holds no count of its tests; each scenario's tags carry its evidence.
test("a count of the fold's tests is refused, wherever it stands in the fold", { skip: needsNativeAddon }, async () => {
  const counted = (line: string) => plan({ spec: spec().replace(`<summary>${titles.spec}</summary>\n\n`, `<summary>${titles.spec}</summary>\n\n${line}\n\n`) });
  for (const line of ["3 tests: 3 proved · formal spec in Verus", "2 tests: 1 proved, 1 planned", "1 test", "2 tests · formal spec in Verus"]) {
    assert.deepEqual(await problems(counted(line)), [{ at: atSpec, problem: "evidence-line", found: line }], line);
  }
  const { problems: found } = await planShapeProblems(counted("2 tests: 2 proved · formal spec in Verus"));
  assert.match(planShapeMessage(found), /take out the line "2 tests: 2 proved · formal spec in Verus": a fold holds no count of its tests, since each scenario's tags carry its evidence/);
  // A fold checked in place and through a model, and one whose formal spec isn't written yet, pass without one.
  const stacked = entrypoint.replace(`// ${titles.spec}`, `// ${titles.spec}\n        // ${titles.model}`);
  const modelsView = formalSpec(entrypoint.replace(titles.spec, titles.model));
  const both = fold(titles.model, sketch("Workers w-1 and w-2 both take renewal r-1, and it is applied once."), modelsView, formalModel, "**Tests**",
    proved.replace("\n\n@test @proved @spot_overdue_refused\nScenario: an overdue loan is refused and stays due on day 10\n  Given a loan due on day 10\n  When  renew_loan runs on day 11\n  Then  it returns Overdue and the loan stays due on day 10", "\n\n@test @checked @AppliedOnce\nScenario: two workers take the same renewal\n  Given renewal r-1 is queued\n  When  workers w-1 and w-2 both take it\n  Then  r-1 is applied once"));
  assert.deepEqual(await problems(plan({ top: `${entrypointSpec(stacked)}\n\n${entrypointModel()}`, model: both })), [], "an invariant checked in place and through a model");
  assert.deepEqual(await problems(plan({ spec: spec("**Formal spec**\n\nNot written yet.") })), [], "a formal spec not written yet");
});

test("an invariant's tests sit under **Tests**, and its groups come once each, in order", { skip: needsNativeAddon }, async () => {
  const loose = fold(titles.spec, diagram, formalSpec(), proved);
  assert.deepEqual(await problems(plan({ spec: loose })), [{ at: atSpec, problem: "group", found: "tests" }]);
  const reversed = fold(titles.spec, diagram, "**Tests**", proved, formalSpec());
  assert.deepEqual(await problems(plan({ spec: reversed })), [{ at: atSpec, problem: "group", found: "Tests, Formal spec" }]);
  const twice = fold(titles.spec, diagram, formalSpec(), "**Tests**", proved, "**Tests**");
  assert.deepEqual(await problems(plan({ spec: twice })), [{ at: atSpec, problem: "group", found: "Formal spec, Tests, Tests" }]);
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(entrypoint, "Formal specs")) })), [
    { at: atSpec, problem: "group", found: "Formal specs" },
  ], "one entrypoint's contract is one spec");
  const { problems: found } = await planShapeProblems(plan({ spec: loose }));
  assert.match(planShapeMessage(found), /put the invariant's tests, every scenario and storyboard, under the label "\*\*Tests\*\*"/);
});

test("an invariant without its tests, their status, its formal group or its storyboard is refused", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan({ unit: fold(titles.unit) })), [{ at: titles.unit, problem: "evidence" }]);
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(), proved.replace("@test @proved @spot_overdue_refused\n", "@test @spot_overdue_refused\n")) })), [
    { at: atSpec, problem: "status" },
  ], "each scenario carries its own status");
  assert.deepEqual(await problems(plan({ spec: fold(titles.spec, diagram, "**Tests**", proved) })), [{ at: atSpec, problem: "formal", found: "" }]);
  // The unit invariant checked formally too: its sentence joins the entrypoint's own folds, stacked with the others.
  const unitModel = formalModel.replace(titles.model, titles.unit);
  const bothModels = entrypointModel(modelLines.replace(`\\* ${titles.model}`, `\\* ${titles.model}\n\\* ${titles.unit}`));
  // Checked by a test that runs the code alone, the model is what the proofs assume; its tests' tags say how it's checked.
  const assumedModel = plan({
    top: `${entrypointSpec()}\n\n${bothModels}`,
    unit: parts.unit.replace("**Tests**", `${unitModel}\n\n**Tests**`),
  });
  assert.deepEqual(await problems(assumedModel), []);
  const unitSpec = formalSpec(entrypoint.replace(titles.spec, titles.unit));
  const bothSpecs = entrypointSpec(entrypoint.replace(`// ${titles.spec}`, `// ${titles.spec}\n        // ${titles.unit}`));
  const checkedSpec = parts.unit.replace("@integration @planned", "@test @checked @spot_one_email").replace("**Tests**", `${unitSpec}\n\n**Tests**`);
  assert.deepEqual(await problems(plan({ top: `${bothSpecs}\n\n${entrypointModel()}`, unit: checkedSpec })), [{ at: titles.unit, problem: "formal", found: "kind" }], "a @checked test is checked against a model, never a spec");
  // The storyboard stands under the tests; the invariant's own diagram, above them, isn't it, and isn't counted as one.
  const storyboard = /\n\n```mermaid\nsequenceDiagram\n {4}participant Member\n {4}participant Page[^]*?\*\*Caption:\*\*[^\n]*/;
  assert.match(parts.browser, storyboard);
  assert.deepEqual(await problems(plan({ browser: parts.browser.replace(storyboard, "") })), [
    { at: titles.browser, problem: "storyboard" },
  ]);
  const screenshots = parts.browser.replace(/```mermaid\nsequenceDiagram\n {4}participant Member\n {4}participant Page[^]*?```/, "![The loan page, due on day 24](loan-page.png)").replace("@planned", "@passed");
  assert.deepEqual(await problems(plan({ browser: screenshots })), []);
});

// The owner's request (December 2026): "require that every invariant has some diagram", of any kind that shows it best.
// Its fold opens with it, captioned, before its labelled groups; a test's storyboard, under the tests, isn't it.
test("every invariant's fold opens with its captioned diagram, of any kind, and a storyboard isn't it", { skip: needsNativeAddon }, async () => {
  const opening = /^(<details>\n<summary>[^<]*<\/summary>\n\n)```mermaid\nsequenceDiagram[^]*?\*\*Caption:\*\*[^\n]*\n\n/;
  const bare = parts.unit.replace(opening, "$1");
  assert.notEqual(bare, parts.unit);
  assert.deepEqual(await problems(plan({ unit: bare })), [{ at: titles.unit, problem: "diagram" }]);
  const { problems: found } = await planShapeProblems(plan({ unit: bare }));
  assert.match(planShapeMessage(found), /- "The renewal email is sent once": open the invariant's fold, under the entrypoint `POST \/loans\/\{id\}\/renew` → `renew_loan`, with its diagram: any diagram or picture that shows the invariant best, with its "\*\*Caption:\*\*" line right under it/);
  assert.deepEqual(await problems(plan({ browser: parts.browser.replace(opening, "$1") })), [{ at: titles.browser, problem: "diagram" }],
    "the storyboard under the tests isn't the invariant's diagram");
  // Any kind of diagram, or a picture, opens it; only its place and its caption are checked.
  for (const kind of ["timeline\n    title Renewals\n    day 3 : renewed", "erDiagram\n    MEMBER ||--o{ LOAN : holds", "gantt\n    title Renewal\n    section Day 3\n    Renew : 0, 1d", "quadrantChart\n    title Loans"]) {
    const drawn = parts.unit.replace(opening, `$1\`\`\`mermaid\n${kind}\n\`\`\`\n\n**Caption:** One renewal of loan l-1.\n\n`);
    assert.deepEqual(await problems(plan({ unit: drawn })), [], kind.split("\n")[0]!);
  }
  const picture = parts.unit.replace(opening, "$1![The email ana@example.com gets](email.png)\n\n**Caption:** The one email a renewal sends.\n\n");
  assert.deepEqual(await problems(plan({ unit: picture })), [], "a picture");
  const uncaptioned = parts.unit.replace(/(```\n\n)\*\*Caption:\*\* One renewal of loan l-1 sends ana@example\.com one email\.\n\n/, "$1");
  assert.notEqual(uncaptioned, parts.unit);
  assert.deepEqual((await problems(plan({ unit: uncaptioned }))).map(({ problem }) => problem), ["caption"]);
  const late = bare.replace("**Tests**", `**Tests**\n\n${sketch("One renewal sends one email.")}`);
  assert.deepEqual(await problems(plan({ unit: late })), [{ at: titles.unit, problem: "diagram" }], "a picture among the tests isn't the invariant's diagram");
  assert.deepEqual(await problems(plan({ unit: fold(titles.unit, "Not written yet.") })), [], "a draft has no diagram yet");
});

test("a formal group with a description, another opening, or a trusted entrypoint is refused", { skip: needsNativeAddon }, async () => {
  const described = formalSpec().replace("[`src/loans.rs:12-20`]", "The contract this invariant rests on.\n\n[`src/loans.rs:12-20`]");
  assert.deepEqual(await problems(plan({ spec: spec(described) })), [{ at: atSpec, problem: "description", found: "The contract this invariant rests on." }]);
  const unlinked = formalSpec().replace(`[\`src/loans.rs:12-20\`](${at("src/loans.rs")}#L12-L20)\n\n`, "");
  assert.deepEqual(await problems(plan({ spec: spec(unlinked) })), [{ at: atSpec, problem: "opening", found: "Formal spec" }]);
  const elided = entrypoint.replace("    ensures\n", "    ...\n    ensures\n");
  assert.deepEqual(await problems(plan(renewing(elided))), [{ at: atTop, problem: "elided" }, { at: atSpec, problem: "elided" }]);
  const step = entrypoint.replace("pub fn renew_loan", "pub fn step");
  // Both folds open with the entrypoint's own contract: a proved invariant never rests on a stand-in it calls.
  assert.deepEqual(await problems(plan(renewing(step))), [
    { at: atTop, problem: "other-function", found: "step" },
    { at: atSpec, problem: "other-function", found: "step" },
  ]);
  const bare = "```rust\npub fn renew_loan(loan: &mut Loan, today: Day) -> (r: Result<(), RenewError>)\n```";
  assert.deepEqual(await problems(plan(renewing(bare))), [
    { at: atTop, problem: "annotation-missing" },
    { at: atSpec, problem: "annotation-missing" },
    { at: atSpec, problem: "no-contract", found: "renew_loan" },
  ], "with no contract, no clause carries the invariant's sentence");
  const trusted = entrypoint.replace("```rust\n", "```rust\n// TRUSTED: the loan store is not verified.\n#[verifier::external_body]\n");
  assert.deepEqual(await problems(plan(renewing(trusted))), [{ at: atSpec, problem: "external-body", found: "renew_loan" }]);
});

// A code host opens a repository-relative link at the repository's default branch for every document in the room
// (`apps/web/src/room-workspace.tsx`: `ref: repository.defaultBranch`), so a plan's lines drift as soon as it moves on.
test("a link to code names the commit its lines come from, in a heading, a formal group and a trusted piece", { skip: needsNativeAddon }, async () => {
  const relative = plan().replace(`→ [\`renew_loan\`](${at("src/loans.rs")}#L12-L40)`, "→ [`renew_loan`](src/loans.rs#L12-L40)");
  assert.deepEqual(await problems(relative), [{ at: atEntry, problem: "link-ref", found: "src/loans.rs#L12-L40" }]);
  const branch = plan({ spec: spec(formalSpec().replace(`${at("spec/loans.rs")}`, "https://github.com/example/loans/blob/main/spec/loans.rs")) });
  assert.deepEqual(await problems(branch), [{ at: atSpec, problem: "link-ref", found: "https://github.com/example/loans/blob/main/spec/loans.rs#L3-L6" }]);
  const trusted = plan({ glossary: parts.glossary.replace(`${at("src/mailer.rs")}#L4-L9`, "src/mailer.rs#L4-L9") });
  assert.deepEqual(await problems(trusted), [{ at: "Glossary", problem: "link-ref", found: "src/mailer.rs#L4-L9" }]);
  const { problems: found } = await planShapeProblems(relative);
  assert.match(planShapeMessage(found), /link src\/loans\.rs#L12-L40 at the commit its lines come from, as a permalink such as https:\/\/github\.com\/<owner>\/<repo>\/blob\/<commit>\/<path>#L<a>-L<b>: a link without one opens at the repository's default branch, whose lines move on/);
});

test("a plan in the older shape is named once, with how to convert it", { skip: needsNativeAddon }, async () => {
  const older = plan({
    entry: diagram,
    spec: [
      `#### Invariant: ${titles.spec}`, "",
      "<details>", "<summary>See tests</summary>", "", proved, "", "</details>", "",
      "<details>", "<summary>See the formal spec</summary>", "", formalSpec().replace("**Formal spec**\n\n", ""), "", "</details>",
    ].join("\n"),
  });
  const found = await problems(older);
  assert.deepEqual(found.filter(({ problem }) => problem === "older-shape"), [
    { at: "plan", problem: "older-shape", found: `#### Invariant: ${titles.spec} and 2 more` },
  ]);
  const { problems: shape } = await planShapeProblems(older);
  assert.match(planShapeMessage(shape), /rewrite the plan in its layout: after its title, "# Summary", "# Entrypoints" and "# Glossary"; under "# Entrypoints", "## 1\. <entrypoint>" and on, each with its one-sentence "- \*\*Description:\*\*" right under it, which the Summary's entry repeats, then "### Formal Spec" and "### Formal Model" holding its own folds, as they apply, then "### Invariants" holding one fold per invariant, a closed `<details>` whose `<summary>` is the invariant as one plain sentence/);
  // The first layout, `##` sections, is named once too.
  const first = plan().replace("# Summary", "## Summary").replace("# Entrypoints", "## Entrypoints").replace("# Glossary", "## Glossary")
    .replace("## 1. `POST", "### `POST").replace("### Formal Spec\n\n", "").replace("### Formal Model\n\n", "").replace("### Invariants\n\n", "");
  assert.deepEqual((await problems(first)).filter(({ problem }) => problem === "older-shape"), [
    { at: "plan", problem: "older-shape", found: "the sections as \"## \" headings" },
  ]);
});

test("the Glossary outside its fold, without its opening line, its closing subsections or its entries' form is refused", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan({ glossary: "**Loan**:\nOne book lent to one member." })), [
    { at: "Glossary", problem: "glossary", found: "**Loan**: One book lent to one member." },
  ]);
  assert.deepEqual(await problems(plan({ glossary: parts.glossary.replace("Shared vocabulary for humans and agents.", "Terms.") })), [
    { at: "Glossary", problem: "glossary-opening", found: "Terms." },
  ]);
  assert.deepEqual(await problems(plan({ glossary: parts.glossary.replace("## Flagged ambiguities", "## Ambiguities") })), [
    { at: "Glossary", problem: "glossary-section", found: "Relationships, Trusted Computing Base" },
    { at: "Glossary", problem: "glossary-entry", found: "- \"Due\" meant both the day and the hour. Settled: a **loan** is due on a day." },
  ], "a subsection not among the closing three is a cluster of terms");
  // The Glossary's subsections are "##" headings, a level under its section, as the owner's layout has every heading.
  assert.deepEqual(await problems(plan({ glossary: parts.glossary.replace("## Flagged ambiguities", "### Flagged ambiguities") })), [
    { at: "Glossary", problem: "glossary-section", found: "### Flagged ambiguities" },
  ]);
  const { problems: deep } = await planShapeProblems(plan({ glossary: parts.glossary.replace("## Flagged ambiguities", "### Flagged ambiguities") }));
  assert.match(planShapeMessage(deep), /write the Glossary's subsection "### Flagged ambiguities" as a "##" heading/);
  // The Glossary's fold is titled "Glossary" and closed like every other.
  const retitled = plan().replace("<summary>Glossary</summary>", "<summary>Terms</summary>");
  assert.deepEqual(await problems(retitled), [{ at: "Glossary", problem: "title", found: "Terms" }]);
  assert.match(planShapeMessage((await planShapeProblems(retitled)).problems), /title the Glossary's fold exactly "Glossary" \(`<details><summary>Glossary<\/summary>`\)/);
  assert.deepEqual(await problems(plan({ glossary: parts.glossary.replace("**Loan**:\nOne book", "**Loan** → one book") })), [
    { at: "Glossary", problem: "glossary-entry", found: "**Loan** → one book lent to one **member**, due on a day such as day 24. _Avo..." },
  ]);
  assert.deepEqual(await problems(plan({ glossary: parts.glossary.replace("- A **member** has many", "A **member** has many") })), [
    { at: "Glossary", problem: "glossary-entry", found: "A **member** has many **loans**; each **loan** is renewed at most once a day." },
  ]);
  assert.deepEqual(await problems(plan({ glossary: parts.glossary.replace(` → [\`src/mailer.rs:4-9\`](${at("src/mailer.rs")}#L4-L9)`, "") })), [
    { at: "Glossary", problem: "glossary-entry", found: "**Mailer** *(assumed)*: Sends one email for each call it gets, to the address..." },
  ]);
});

test("each problem's message says what to change, and plan check names them and exits 1", { skip: needsNativeAddon }, async () => {
  const broken = plan({
    spec: spec(formalSpec(), proved).replace(`<summary>${titles.spec}</summary>\n\n`, `<summary>${titles.spec}</summary>\n\n2 tests: 2 proved\n\n`),
    unit: parts.unit.replace("\n\n</details>", "\n\n```sh\ncargo test renewal_email_sent_once\n```\n\n</details>"),
  });
  const { problems: found } = await planShapeProblems(broken);
  const message = planShapeMessage(found);
  assert.match(message, /^In this plan, 2 places break create-plan-artifact's shape:/);
  assert.match(message, /- "A loan that isn't overdue is due 14 days later": take out the line "2 tests: 2 proved"/);
  assert.match(message, /- "The renewal email is sent once": take out the code that starts "cargo test renewal_email_sent_once": the only code is the formal spec or model, in the entrypoint's formal fold or .*in an invariant's fold/);
  const dir = await loanRepository();
  try {
    await writeFile(join(dir, "broken.md"), broken);
    await writeFile(join(dir, "good.md"), plan());
    const out: string[] = [];
    const io = { out: (text: string) => out.push(text), err: (text: string) => out.push(text) };
    assert.equal(await runTool("plan", "check", ["--repo", dir, join(dir, "broken.md")], io), 1);
    assert.match(out.join(""), /broken\.md\nIn this plan, 2 places break/);
    out.length = 0;
    assert.equal(await runTool("plan", "check", ["--repo", dir, join(dir, "good.md")], io), 0);
    assert.match(out.join(""), /good\.md: it has create-plan-artifact's shape/);
    out.length = 0;
    // Outside a git repository and with no --repo, the tests the scenarios name are unread, so the plan isn't passed.
    assert.equal(await runTool("plan", "check", [join(dir, "good.md")], io), 1);
    assert.match(out.join(""), /couldn't check the tests the plan's scenarios name: the plan's file isn't in a git repository, and no repository was named: name it with --repo <dir>/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("the refund plan every example and the pins tests read passes plan check", { skip: needsNativeAddon }, async () => {
  const fixture = await readFile(new URL("./fixtures/pinning/refund-plan.md", import.meta.url), "utf8");
  const check = await checkPlan(fixture);
  assert.equal(planFails(check), false, planCheckMessage(check));
});

// The template is what an agent copies to write a plan: each of its placeholders filled in with the loan plan's values,
// it passes plan check, so the template never asks for a shape the check refuses.
test("a plan written from create-plan-artifact's template passes plan check", { skip: needsNativeAddon }, async () => {
  const template = await readFile(join(repoRoot, "apps/skills/core/create-plan-artifact/references/template.md"), "utf8");
  const skeleton = /^````markdown\n([^]*?)^````$/m.exec(template)?.[1];
  assert.ok(skeleton, "the template holds its skeleton in a markdown fence");
  const link = (file: string, lines: string, path = file) => `[\`${file}:${lines}\`](${at(path)}#L${lines.replace("-", "-L")})`;
  /** The model's lines, each invariant's statement under its sentence: both in the entrypoint's fold, one in an invariant's. */
  const model = (...kept: string[]) => [
    link("RenewQueue.tla", "20-23", "models/tla/RenewQueue.tla"), "", "```tla",
    ...kept.includes(titles.spec) ? [`\\* ${titles.spec}`] : [], "Renewed == \\A l \\in Renewed : due[l] = before[l] + 14",
    ...kept.includes(titles.model) ? [`\\* ${titles.model}`] : [], "AppliedOnce == \\A r \\in Renewals : applied[r] <= 1", "```",
  ].join("\n");
  const fills: [string, string][] = [
    ["# <Plan title>", "# Loan Renewal Specification"],
    ["| <author>   | `<tag>`, `<tag>`, …     |", "| ana        | `loans`, `renewal`      |"],
    ["<one line: what the code does for its callers, in their words>", "a member renews a loan, which moves its due date."],
    ["  - <entrypoint exactly as the heading writes it, links as code spans>: <its description, word for word>", "  - `POST /loans/{id}/renew` → `renew_loan`: The loan page asks to renew a loan."],
    ["<relative path to research>", "../../research/loans/renew.md"],
    ["<a compact system diagram: caller, entrypoint, decision, effects and visible outcomes>", [
      "```mermaid", "flowchart LR", '    Member --> Page --> Renew["renew_loan"]',
      '    Renew -->|Allowed| Save["Save and show the new date"]',
      '    Renew -->|Overdue| Refuse["Keep the old date"]', "```",
    ].join("\n")],
    ["<what this path guarantees and where the guarantee stops>", "A renewal moves the due date by 14 days. The proof assumes the store saves the new date."],
    ["<Scope, preconditions, postconditions, observable effects and security boundaries. Link shared evidence and definitions.>", "Only the borrower can renew a loan. An overdue loan keeps its due date."],
    ["<Question>", "When is a loan overdue?"],
    ["<Options and consequences.>", "Allow renewal on the due day or end renewals a day earlier."],
    ["<Choice and chat link.>", "Allow renewal on the due day."],
    ["## 1. `<entrypoint as its caller sees it>` → [`<function>`](<permalink to the function's lines at its commit>)", `## 1. \`POST /loans/{id}/renew\` → [\`renew_loan\`](${at("src/loans.rs")}#L12-L40)`],
    ["- **Description:** <one sentence, ending with a period: what this entrypoint does for its caller, in their words>", "- **Description:** The loan page asks to renew a loan."],
    ["[`<file>:<a>-<b>`](<permalink to the lines at their commit>)\n\n```<language>\n<signature>\n    // <an invariant of this entrypoint, word for word>\n    <clause>\n    // <another invariant of this entrypoint, word for word>\n    <clause>\n```", `${link("src/loans.rs", "12-20")}\n\n${entrypoint}`],
    ["[`<file>:<a>-<b>`](<permalink to the lines at their commit>)\n\n```<language>\n<the model's statement of each invariant, its comment that invariant word for word>\n```", model(titles.spec, titles.model)],
    ["<summary><the invariant as one plain sentence, at most 200 characters></summary>", `<summary>${titles.spec}</summary>`],
    ["<a diagram that shows this invariant best: any kind, chosen for its rule>\n\n**Caption:** <what it shows and the one thing to notice; each color it uses, in plain words>", diagram],
    ["[`<file>:<a>-<b>`](<permalink to the lines at their commit>)\n\n```<language>\n<signature>\n    // <this invariant, word for word>\n    <the clause that states it>\n    <the other clauses, without their comments>\n```", `${link("src/loans.rs", "12-20")}\n\n${entrypoint}`],
    ["[`<file>:<a>-<b>`](<permalink to the lines at their commit>)\n\n```<language>\n<a helper's contract, only when the entrypoint's contract or a test here relies on it, this invariant's comment alone>\n```", [
      link("src/loans.rs", "30-34"), "", "```rust", "fn overdue(loan: &Loan, today: Day) -> (r: bool)", "    ensures", "        r == (today > loan.due),", "```",
    ].join("\n")],
    ["[`<file>:<a>-<b>`](<permalink to the lines at their commit>)\n\n```<language>\n<each spec function or lemma this invariant uses: the clauses it is about, \"...\" for the rest>\n```", [
      link("spec/loans.rs", "3-6"), "", "```rust", "pub open spec fn renew_post(before: Loan, after: Loan, today: Day, r: Result<(), RenewError>) -> bool {",
      "    &&& r is Ok ==> after.due == before.due + 14", "    ...", "}", "```",
    ].join("\n")],
    ["[`<file>:<a>-<b>`](<permalink to the lines at their commit>)\n\n```<language>\n<the model's statement of this invariant, its comment this invariant word for word, and the definitions it needs>\n```", model(titles.spec)],
    ["```gherkin\n@test @<evidence> @<the test's function name>\nScenario: <a concrete example, named in plain words>\n  Given <real starting values>\n  When  <the action>\n  Then  <the result the invariant forces>\n```", [
      "```gherkin", "@test @proved @spot_renew_on_day_3", "Scenario: a loan due on day 10 renewed on day 3 is due on day 24", "  Given a loan due on day 10",
      "  When  renew_loan runs on day 3", "  Then  the loan is due on day 24", "```",
    ].join("\n")],
    ["<a concrete example, named in plain words>", "a loan due on day 10 renewed on day 3 is due on day 24"],
    ["```gherkin\n@<the test's tool> @<evidence>\nScenario: <a computer use test, named in plain words>\n  Given <real starting values>\n  When  <the action>\n  Then  <what the screen shows>\n```", [
      "```gherkin", "@agent-browser @planned", "Scenario: renewing on the loan page shows day 24", "  Given the loan page shows a loan due on day 10",
      "  When  the member clicks Renew on day 3", "  Then  the page shows due on day 24", "```",
    ].join("\n")],
    ["<a computer use test, named in plain words>", "renewing on the loan page shows day 24"],
    ["<its storyboard: its screenshots, or a Mermaid flow of its steps until it runs>\n\n**Caption:** <what the steps show, in plain words>", [
      "```mermaid", "sequenceDiagram", "    participant Member", "    participant Page as Loan page", "    Member->>Page: click Renew", "    Page-->>Member: shows due on day 24", "```",
      "", "**Caption:** The member clicks Renew, and the loan page shows due on day 24.",
    ].join("\n")],
    ["Still open: <a question about this invariant, if there is one>. Until someone answers, the plan assumes <answer>.",
      "Still open: which day counts as overdue? Until someone answers, the plan assumes the day after the due day."],
    ["<the next invariant's fold; one with no contract or model anywhere holds its diagram and **Tests**>", [
      fold(titles.model, sketch("Workers w-1 and w-2 both take renewal r-1, and it is applied once."), `**Formal model**\n\n${model(titles.model)}`, "**Tests**", [
        "```gherkin", "@test @checked @AppliedOnce", "Scenario: two workers take the same renewal", "  Given renewal r-1 is queued", "  When  workers w-1 and w-2 both take it",
        "  Then  r-1 is applied once", "```",
      ].join("\n")),
      parts.unit,
    ].join("\n\n")],
    ["## <Term cluster>\n\n**<Term>**:\n<One or two sentences on what it IS, using other glossary terms in **bold**, at the level of the domain.>\n_Avoid_: <other words for the same thing>", [
      "## Loans", "", "**Loan**:", "One book lent to one **member**, due on a day such as day 24.", "_Avoid_: borrowing, checkout", "",
      "**`renew_post`**:", "The result of a **renewal**: a loan due on day 10 and renewed on day 3 is due on day 24.",
    ].join("\n")],
    ["- <A **term** relates to many/one **term** …>", "- A **member** has many **loans**; each **loan** is renewed at most once a day."],
    ["- \"<word>\" meant both <X> and <Y>. Settled: <which term means what>.", "- \"Due\" meant both the day and the hour. Settled: a **loan** is due on a day."],
    ["**<Trusted piece>** *(assumed)*:\n<What the proofs assume about it, in plain words.> → [`<file>:<a>-<b>`](<permalink to its contract at its commit>)", [
      "**Mailer** *(assumed)*:", `Sends one email for each call it gets, to the address it is given. → ${link("src/mailer.rs", "4-9")}`,
    ].join("\n")],
  ];
  let plan = skeleton;
  for (const [placeholder, value] of fills) {
    assert.ok(plan.includes(placeholder), `the template still writes ${JSON.stringify(placeholder.slice(0, 80))}`);
    plan = plan.replaceAll(placeholder, value);
  }
  assert.deepEqual(plan.match(/<(?!\/?(?:details|summary)>)[a-z][^<>\n]*>/gi) ?? [], [], "every placeholder is filled in");
  const check = await checkPlan(plan);
  assert.equal(planFails(check), false, planCheckMessage(check));
});

/** Each example plan or invariant the skills and docs show, as the Markdown inside its fence, with where it is. */
async function examplePlans(): Promise<{ at: string; text: string }[]> {
  const files = [
    // A recursive listing names files with the platform's separator, \ on Windows; every path here uses /.
    ...(await readdir(join(repoRoot, "apps/skills"), { recursive: true })).filter(file => file.endsWith(".md")).map(file => `apps/skills/${file.split(sep).join("/")}`),
    ...(await readdir(join(repoRoot, "docs"), { recursive: true })).filter(file => file.endsWith(".md")).map(file => `docs/${file.split(sep).join("/")}`),
    "README.md",
  ];
  const examples: { at: string; text: string }[] = [];
  for (const file of files) {
    // The template is the skeleton of placeholders to fill, not a plan.
    if (file.endsWith("create-plan-artifact/references/template.md")) continue;
    const text = await readFile(join(repoRoot, file), "utf8");
    for (const match of text.matchAll(/^(`{3,}|~{3,})markdown\n([^]*?)^\1\s*$/gm)) {
      const body = match[2]!.split("\n").map(line => line.replace(/^> ?/, "")).join("\n");
      if (/^\*\*Tests\*\*$/m.test(body) || /^#### Invariant: /m.test(body)) examples.push({ at: `${file}:${text.slice(0, match.index).split("\n").length}`, text: body });
    }
  }
  return examples;
}

/**
 * The loan plan's Summary, naming these entrypoint headings in its Entrypoints bullet, as their headings write them, each
 * with its Description.
 */
const summaryNaming = (entries: readonly { heading: string; description: string }[]) => parts.summary.replace(/ {2}- `POST \/loans[^\n]*/,
  entries.map(({ heading, description }) => `  - ${heading.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").trim()}: ${description}`).join("\n"));

const glossaryCard = [
  "<details>", "<summary>Glossary</summary>", "", "Shared vocabulary for humans and agents.", "", "## Relationships", "",
  "## Flagged ambiguities", "", "## Trusted Computing Base", "", "</details>",
].join("\n");

// An example drifts from the shape without anyone noticing: the worked invariant in sections.md once tagged only its
// first scenario. Every example invariant or plan the skills and docs show passes the shape check, inside a minimal
// plan when it is a fragment. A placeholder such as `<owner>` stands for a real value, so it is filled in first.
test("every example plan and invariant in the skills and docs has create-plan-artifact's shape", { skip: needsNativeAddon }, async () => {
  const examples = await examplePlans();
  assert.ok(examples.filter(({ at: where }) => where.startsWith("apps/skills/core/create-plan-artifact/references/sections.md")).length >= 3, "the worked invariants are read");
  for (const { at: where, text } of examples) {
    const filled = text.replaceAll("<owner>", "example").replaceAll("<repo>", "repo").replaceAll("<commit>", commit);
    const entries = [...filled.matchAll(/^## \d+\. (.+)\n\n- \*\*Description:\*\* (.+)$/gm)].map(([, heading, description]) => ({ heading: heading!, description: description! }));
    const fragment = { heading: "Example entrypoint", description: "A caller starts here." };
    const whole = /^# Entrypoints$/m.test(filled) ? filled : [
      "# Example", "", "# Summary", "", summaryNaming(entries.length ? entries : [fragment]),
      "", "# Entrypoints", "",
      ...(entries.length ? [] : [`## 1. ${fragment.heading}`, "", `- **Description:** ${fragment.description}`, "", "### Invariants", ""]),
      filled, "", "# Glossary", "", glossaryCard, "",
    ].join("\n");
    const { problems: found } = await planShapeProblems(whole);
    assert.deepEqual(found, [], `${where} breaks the shape:\n${planShapeMessage(found)}`);
  }
});

test("every kind of problem has its own fix", () => {
  const messages = shapeProblemKinds.map(problem => planShapeMessage([{ at: "Example", problem, found: "x", expected: "y" }]).split("\n")[1]!);
  for (const [index, message] of messages.entries()) assert.doesNotMatch(message, /undefined/, String(shapeProblemKinds[index]));
  assert.equal(new Set(messages).size, messages.length, "no two kinds share a message");
});

// A group is what its code is, never what its label says: Verus code labelled as a model is still read as a formal
// spec, its contract and the names it calls included, and TLA+ code labelled as a spec is still read as a model.
test("a formal group's kind comes from its code: a mislabelled group is refused for its label and still read as what it is", { skip: needsNativeAddon }, async () => {
  const step = entrypoint.replace("pub fn renew_loan", "pub fn step");
  assert.deepEqual(await problems(plan(renewing(step, "Formal model"))), [
    { at: atTop, problem: "other-function", found: "step" },
    { at: atSpec, problem: "other-function", found: "step" },
    { at: atSpec, problem: "group", found: "Formal model" },
  ]);
  const mislabelled = plan({ spec: spec(formalSpec(entrypoint, "Formal model")), top: "" })
    .replace("**`renew_post`**:\nThe result of a **renewal**: a loan due on day 10 and renewed on day 3 is due on day 24.\n\n", "");
  const check = await checkPlan(mislabelled);
  assert.deepEqual(check.misses.map(({ name }) => name), ["renew_post"], "the Glossary check reads the contract a mislabelled group opens with");
  const tla = plan({ model: parts.model.replace("**Formal model**", "**Formal spec**") });
  assert.deepEqual(await problems(tla), [{ at: titles.model, problem: "group", found: "Formal spec" }]);
});

test("an invariant's block pairs with the entrypoint's block its link names when two files declare the same name, and a link that names neither is a problem", { skip: needsNativeAddon }, async () => {
  // The model and its model checker's module both define AppliedOnce, each its own way.
  const checker = [
    `[\`MCRenewQueue.tla:3-5\`](${at("models/tla/MCRenewQueue.tla")}#L3-L5)`,
    "",
    "```tla",
    "\\* Two workers never apply the same renewal twice",
    "AppliedOnce == \\A r \\in Renewals : applied[r] \\in {0, 1}",
    "```",
  ].join("\n");
  const top = `${entrypointSpec()}\n\n${entrypointModel(`${modelLines}\n\n${checker}`)}`;
  const quoting = (lines: string) => parts.model.replace(formalModel, `**Formal model**\n\n${lines}`);
  // The invariant's fold quotes the second file's block, which declares the name the first file's block declares too.
  assert.deepEqual(await problems(plan({ top, model: quoting(checker) })), []);
  assert.deepEqual(await problems(plan({ top, model: quoting(checker.replace("applied[r] \\in {0, 1}", "applied[r] \\in {0, 1, 2}")) })), [
    { at: titles.model, problem: "annotation-view", found: "AppliedOnce == \\A r \\in Renewals : applied[r] \\in {0, 1, 2}" },
  ], "compared with the block its link names, a changed line still shows");
  // A link to a third file names neither block, so the check can't tell which code the fold shows.
  const elsewhere = checker.replace(/\[`MCRenewQueue[^\n]*\n\n/, `[\`Other.tla:1-3\`](${at("models/tla/Other.tla")}#L1-L3)\n\n`);
  assert.deepEqual(await problems(plan({ top, model: quoting(elsewhere) })), [
    { at: titles.model, problem: "annotation-ambiguous", found: "AppliedOnce == \\A r \\in Renewals : applied[r] \\in {0, 1}" },
  ]);
  // The same file and lines in another repository are another place.
  const forked = checker.replace(at("models/tla/MCRenewQueue.tla"), at("models/tla/MCRenewQueue.tla").replace("/example/loans/", "/example/fork/"));
  assert.deepEqual(await problems(plan({ top, model: quoting(forked) })), [
    { at: titles.model, problem: "annotation-ambiguous", found: "AppliedOnce == \\A r \\in Renewals : applied[r] \\in {0, 1}" },
  ], "a link to another repository names neither block");
  // An owner named like a code host's marker, such as `src`, is still part of the repository's name.
  const owned = (text: string, repository: string) => text.replaceAll("/example/loans/", `/src/${repository}/`);
  assert.deepEqual(await problems(plan({ top: owned(top, "loans"), model: quoting(owned(checker, "fork")) })), [
    { at: titles.model, problem: "annotation-ambiguous", found: "AppliedOnce == \\A r \\in Renewals : applied[r] \\in {0, 1}" },
  ], "the owner src and another repository name neither block");
  assert.deepEqual(await problems(plan({ top: owned(top, "loans"), model: quoting(owned(checker, "loans")) })), [], "the owner src and the same repository name the block");
  // On GitHub, a folder named `-` holding `blob` is part of the file's path, never GitLab's marker.
  const dashed = (text: string, folder: string) => text.replaceAll("models/tla/MCRenewQueue.tla", `models/tla/-/blob/${folder}/MCRenewQueue.tla`);
  const dashedTop = `${entrypointSpec()}\n\n${entrypointModel(`${modelLines}\n\n${dashed(checker, "first")}`)}`;
  assert.deepEqual(await problems(plan({ top: dashedTop, model: quoting(dashed(checker, "second")) })), [
    { at: titles.model, problem: "annotation-ambiguous", found: "AppliedOnce == \\A r \\in Renewals : applied[r] \\in {0, 1}" },
  ], "two files under a folder named - are two places on GitHub");
  assert.deepEqual(await problems(plan({ top: dashedTop, model: quoting(dashed(checker, "first").replace(commit, "9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a291807")) })), [], "the same file at another commit is the same place");
  // Azure DevOps pins its commit in `version`: the same file and lines at another commit are the same place.
  const azure = (path: string, lines: string, pin: string) => `https://dev.azure.com/example/loans/_git/loans?path=/${path}&version=GC${pin}&line=${lines.split("-")[0]}&lineEnd=${lines.split("-")[1]}&lineStartColumn=1&lineEndColumn=1`;
  const later = "9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a291807";
  const azureModel = modelLines.replace(`${at("models/tla/RenewQueue.tla")}#L20-L24`, azure("models/tla/RenewQueue.tla", "20-24", commit));
  const azureChecker = (pin: string) => checker.replace(`${at("models/tla/MCRenewQueue.tla")}#L3-L5`, azure("models/tla/MCRenewQueue.tla", "3-5", pin));
  const azureTop = `${entrypointSpec()}\n\n${entrypointModel(`${azureModel}\n\n${azureChecker(commit)}`)}`;
  assert.deepEqual(await problems(plan({ top: azureTop, model: quoting(azureChecker(later)) })), [], "an Azure DevOps link to the same file and lines at another commit names the same block");
});

test("a model checker's configuration beside the model is not a second model", { skip: needsNativeAddon }, async () => {
  const config = `\n\n[\`MC.cfg:1-3\`](${at("models/tla/MC.cfg")}#L1-L3)\n\n\`\`\`tla\nCONSTANTS Renewals = {r1, r2}\nPROPERTY AppliedOnce\n\`\`\``;
  assert.deepEqual(await problems(plan({ model: parts.model.replace(formalModel, formalModel + config) })), []);
  const two = config.replace(`[\`MC.cfg:1-3\`](${at("models/tla/MC.cfg")}#L1-L3)`, `[\`Renewals.tla:1-3\`](${at("models/tla/Renewals.tla")}#L1-L3)`);
  assert.deepEqual(await problems(plan({ model: parts.model.replace(formalModel, formalModel + two) })), [
    { at: titles.model, problem: "group", found: "Formal model" },
  ], "two model files make \"Formal models\"");
});

test("a formal spec that opens with several entrypoints' contracts has each of them read, and its Glossary checked for each", { skip: needsNativeAddon }, async () => {
  const second = `\n\n[\`src/loans.rs:40-44\`](${at("src/loans.rs")}#L40-L44)\n\n\`\`\`rust\npub fn return_loan(loan: &mut Loan) -> (r: bool)\n    ensures\n        return_post(*old(loan), *loan),\n\`\`\`\n\n[\`spec/loans.rs:8-9\`](${at("spec/loans.rs")}#L8-L9)\n\n\`\`\`rust\npub open spec fn return_post(before: Loan, after: Loan) -> bool { after.returned }\n\`\`\``;
  const both = plan(renewing(entrypoint + second, "Formal specs"))
    .replace(`→ [\`renew_loan\`](${at("src/loans.rs")}#L12-L40)`, `→ [\`renew_loan\`](${at("src/loans.rs")}#L12-L40), \`return_loan\``)
    .replace("→ `renew_loan`: The loan page", "→ `renew_loan`, `return_loan`: The loan page");
  const check = await checkPlan(both);
  assert.deepEqual(check.shape, []);
  assert.deepEqual(check.misses.map(({ name }) => name), ["return_post"], "the second entrypoint's contract is read too");
  const elided = both.replaceAll("        return_post(*old(loan), *loan),", "        ...");
  assert.ok((await problems(elided)).some(({ problem }) => problem === "elided"), "the second contract is shown whole too");
});

test("a wireframe is a picture, never code, and takes a caption like any picture", { skip: needsNativeAddon }, async () => {
  const sketch = "```wireframe\n[ Renew ]  due: day 24\n```";
  const withSketch = (more: string) => plan({ browser: parts.browser.replace("\n\n</details>", `\n\n${more}\n\n</details>`) });
  assert.deepEqual(await problems(withSketch(`${sketch}\n\n**Caption:** The Renew button and the new due date.`)), []);
  assert.deepEqual(await problems(withSketch(sketch)), [
    { at: titles.browser, problem: "caption", found: "the sketch that starts \"[ Renew ]  due: day 24\"" },
  ]);
});

// `plan check` passes a draft, since planning goes on.
test("an invariant or a group that reads \"Not written yet\" passes plan check", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan({ spec: fold(titles.spec, "Not written yet.") })), []);
  assert.deepEqual(await problems(plan({ spec: spec("**Formal spec**\n\nNot written yet.", proved) })), []);
});

// A Markdown formatter writes emphasis with underscores, so `*(assumed)*` may come back as `_(assumed)_`: the plan
// passes either way.
test("a plan whose emphasis a formatter wrote with underscores passes as it was written", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan().replace("**Mailer** *(assumed)*:", "**Mailer** _(assumed)_:")), []);
});

// The owner's rule (December 2026): a formal group shows the entrypoint's contract and the spec functions and lemmas it
// uses, and every test the unit has is a Gherkin scenario under "**Tests**", never code in a formal group.
test("a test in a formal group is refused, with where it goes instead", { skip: needsNativeAddon }, async () => {
  const withTest = `${formalSpec()}\n\n[\`tests/loans.rs:3\`](${at("tests/loans.rs")}#L3)\n\n\`\`\`rust\nproof fn spot_renew_on_day_3() {}\n\`\`\``;
  assert.deepEqual(await problems(plan({ spec: spec(withTest) })), [{ at: atSpec, problem: "test-in-spec", found: "spot_renew_on_day_3" }]);
  const marked = withTest.replace("proof fn spot_renew_on_day_3() {}", "/// pdd_spot: renewing on day 3.\nproof fn renews_on_day_3() {}");
  assert.deepEqual(await problems(plan({ spec: spec(marked) })), [{ at: atSpec, problem: "test-in-spec", found: "renews_on_day_3" }]);
  const tlaSpot = parts.model.replace(formalModel, `${formalModel}\n\n[\`RenewSpots.tla:3\`](${at("models/tla/RenewSpots.tla")}#L3)\n\n\`\`\`tla\nspot_applied_once == TRUE\n\`\`\``);
  assert.ok((await problems(plan({ model: tlaSpot }))).some(({ problem, found }) => problem === "test-in-spec" && found === "spot_applied_once"));
  const { problems: found } = await planShapeProblems(plan({ spec: spec(withTest) }));
  assert.match(planShapeMessage(found), /move the test `spot_renew_on_day_3` out of the formal group into a Gherkin scenario under "\*\*Tests\*\*", tagged with its evidence and its own name \(`@test @proved @spot_renew_on_day_3`\)/);
});

test("each @test scenario names its test with one tag beside @test and its status", { skip: needsNativeAddon }, async () => {
  const unnamed = proved.replace("@test @proved @spot_overdue_refused\n", "@test @proved\n");
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(), unnamed) })), [
    { at: atSpec, problem: "test-name", found: "an overdue loan is refused and stays due on day 10" },
  ]);
  const twice = proved.replace("@test @proved @spot_overdue_refused\n", "@test @proved @spot_overdue_refused @wip\n");
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(), twice) })), [
    { at: atSpec, problem: "test-name", found: "an overdue loan is refused and stays due on day 10" },
  ]);
  assert.deepEqual(await problems(plan({ unit: parts.unit.replace("@integration @planned", "@integration @planned @renewal_email_once") })), [],
    "an empirical test's name is its own business");
});

test("a tests file the repository commits as a link to a file outside it isn't read, so the tests it declares count for nothing", { skip: needsNativeAddon || (process.platform === "win32" && "a link to a file needs the right to make one") }, async t => {
  const dir = await loanRepository();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const outside = join(temporary("plan-tests-outside-"), "loans.rs");
  await writeFile(outside, await readFile(join(dir, "tests", "loans.rs"), "utf8"));
  await rm(join(dir, "tests", "loans.rs"));
  await symlink(outside, join(dir, "tests", "loans.rs"));
  const git = (...args: string[]) => execFileSync("git", ["-C", dir, ...args], { stdio: "ignore", env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: devNull } });
  git("init", "-q");
  git("add", "-A");
  const { problems: found } = await planTestProblems(plan(), { repo: dir, planDir: dir });
  assert.deepEqual(found.filter(problem => problem.problem === "test-unknown").map(problem => problem.found).sort(), ["spot_overdue_refused", "spot_renew_on_day_3"]);
});

test("in the repository, a scenario names a test some file declares, and every test of the unit's tests files has a scenario", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await testProblems(plan()), []);
  const typo = plan({ spec: spec(formalSpec(), proved.replace("@spot_overdue_refused", "@spot_overdue_refusd")) });
  assert.deepEqual(await testProblems(typo), [
    { at: atSpec, problem: "test-unknown", found: "spot_overdue_refusd" },
    { at: "plan", problem: "test-missing", found: "spot_overdue_refused", expected: "tests/loans.rs:5" },
  ]);
  const planned = plan({ spec: spec(formalSpec(), proved.replace("@test @proved @spot_overdue_refused", "@test @planned @spot_overdue_refused_later")) });
  assert.deepEqual(await testProblems(planned), [
    { at: "plan", problem: "test-missing", found: "spot_overdue_refused", expected: "tests/loans.rs:5" },
  ], "a planned test may still be unwritten, but the unit's written tests are all shown");
  const extra = "/// pdd_spot: renewing twice in a day.\n#[test]\nfn renews_twice() {}\n\nproof fn helper() {}\n";
  assert.deepEqual(await testProblems(plan(), { "tests/loans.rs": (await loanTestsFile()) + extra }), [
    { at: "plan", problem: "test-missing", found: "renews_twice", expected: "tests/loans.rs:9" },
  ], "a test is named spot_… or marked pdd_spot; any other function is not");
  const inline = "pub fn renew_loan() {}\n#[cfg(test)]\nmod tests {\n    /// pdd_spot: day 3.\n    #[test]\n    fn day_three() {}\n}\n";
  assert.deepEqual(await testProblems(plan(), { "src/loans.rs": inline }), [
    { at: "plan", problem: "test-missing", found: "day_three", expected: "src/loans.rs:6" },
  ], "a file a formal group links is one of the unit's tests files");
});

// A unit's tests often sit in the file its formal group links, and another unit's tests file may declare a test of the
// same name: that name is the linked file's test, so it doesn't make the other file one of this plan's tests files.
test("a file that declares a test only by a name a linked file declares too isn't one of the unit's tests files", { skip: needsNativeAddon }, async () => {
  const code = entrypoint.replace(/^```rust\n|\n```$/g, "").concat("\n{\n    unimplemented!()\n}\n");
  const linkedTests = `${code}#[cfg(test)]\nmod tests {\n    #[test]\n    fn spot_renew_on_day_3() {}\n\n    #[test]\n    fn spot_overdue_refused() {}\n}\n`;
  const otherUnit = "verus! {\nproof fn spot_overdue_refused() {}\n\nproof fn spot_other_unit_only() {}\n}\n";
  assert.deepEqual(await testProblems(plan(), { "src/loans.rs": linkedTests, "tests/loans.rs": "", "tests/vir.rs": otherUnit }), []);
  assert.deepEqual(await testProblems(plan(), { "tests/vir.rs": otherUnit }), [
    { at: "plan", problem: "test-missing", found: "spot_other_unit_only", expected: "tests/vir.rs:4" },
  ], "a name no linked file declares still makes a file that declares it one of the unit's tests files");
});

// Only a linked file's tests count: an ordinary function there that shares a test's name leaves the tests file that
// declares that test one of the unit's tests files.
test("a helper in a linked file that shares a test's name still leaves the test's own file one of the tests files", { skip: needsNativeAddon }, async () => {
  const code = entrypoint.replace(/^```rust\n|\n```$/g, "").concat("\n{\n    unimplemented!()\n}\n\nfn checks_overdue() -> bool {\n    true\n}\n");
  const tests = "verus! {\n/// pdd_spot: an overdue loan is refused.\nproof fn checks_overdue() {}\n\nproof fn spot_unshown() {}\n}\n";
  const named = plan({ spec: spec(formalSpec(), proved.replace("@spot_overdue_refused", "@checks_overdue")) });
  const onlyDay3 = "verus! {\nproof fn spot_renew_on_day_3() {}\n}\n";
  assert.deepEqual(await testProblems(named, { "src/loans.rs": code, "tests/loans.rs": onlyDay3, "tests/overdue.rs": tests }), [
    { at: "plan", problem: "test-missing", found: "spot_unshown", expected: "tests/overdue.rs:5" },
  ]);
});

test("refuted tests, TLA+ tests, and links at any ref are read the same way", { skip: needsNativeAddon }, async () => {
  const refutedFile = "verus! {\n#[cfg(pdd_refute = \"renewing overdue\")]\nproof fn refuted_overdue_renewed() {}\n\nproof fn refuted_twice_a_day() {}\n}\n";
  const withRefuted = proved.replace(/```$/, "\n@test @refuted @refuted_overdue_renewed\nScenario: a renewal of an overdue loan is refused by Verus\n  Given a loan due on day 10\n  When  a proof claims renew_loan renews it on day 11\n  Then  Verus refuses the claim\n```");
  const refuted = plan({ spec: spec(formalSpec(), withRefuted) });
  assert.deepEqual(await testProblems(refuted, { "tests/refuted/loans.rs": refutedFile }), [
    { at: "plan", problem: "test-missing", found: "refuted_twice_a_day", expected: "tests/refuted/loans.rs:5" },
  ]);
  const missing = await testProblems(refuted, { "tests/refuted/loans.rs": refutedFile });
  assert.match(planShapeMessage(missing), /show the test `refuted_twice_a_day` \(tests\/refuted\/loans\.rs:5\) as a Gherkin scenario under "\*\*Tests\*\*" in the invariant it checks, tagged with its evidence and its own name \(`@test @refuted @refuted_twice_a_day`\)/);
  const spots = "(* pdd_spot: an applied renewal\nis applied once. *)\nAppliedOnceR1 == TRUE\n\nspot_applied_twice == TRUE\n";
  const spotsPlan = plan({ model: parts.model.replace("@test @checked @AppliedOnce", "@test @checked @spot_applied_twice") });
  assert.deepEqual(await testProblems(spotsPlan, { "models/tla/Renew/RenewSpots.tla": spots }), [
    { at: "plan", problem: "test-missing", found: "AppliedOnceR1", expected: "models/tla/Renew/RenewSpots.tla:3" },
  ]);
  const branch = plan().replaceAll(at("spec/loans.rs"), "https://github.com/acme/loans/blob/pdd-kit/plan/r7/spec/loans.rs");
  assert.deepEqual(await testProblems(branch, { "spec/loans.rs": "proof fn spot_post_holds() {}\n" }), [
    { at: "plan", problem: "test-missing", found: "spot_post_holds", expected: "spec/loans.rs:1" },
  ], "a GitHub link's path follows its ref, whatever slashes the ref holds");
});

// The owner's rule (December 2026): an invariant that tests running the code check still shows the formal spec or model
// the proofs assume, such as a trusted piece's `external_body` contract.
test("an invariant tests that run the code check shows the contract the proofs assume", { skip: needsNativeAddon }, async () => {
  const mailer = [
    "```rust",
    "#[verifier::external_body]",
    "// TRUSTED: the mail service is outside the proofs.",
    "pub fn send_renewal_email(loan: &Loan) -> (sent: u64)",
    "    ensures",
    `        // ${titles.unit}`,
    "        sent == 1,",
    "```",
  ].join("\n");
  const loansLink = `[\`src/loans.rs:12-20\`](${at("src/loans.rs")}#L12-L20)`;
  const mailerLink = `[\`src/mailer.rs:4-9\`](${at("src/mailer.rs")}#L4-L9)`;
  // The entrypoint's fold shows the trusted piece's contract the email invariant rests on, annotated as its own are.
  const top = `${fold("Formal spec", loansLink, entrypoint, mailerLink, mailer)}\n\n${entrypointModel()}`;
  const unitView = entrypoint.replace(`        // ${titles.spec}\n`, "");
  const unit = parts.unit
    .replace("**Tests**", `**Formal spec**\n\n${loansLink}\n\n${unitView}\n\n${mailerLink}\n\n${mailer}\n\n**Tests**`);
  assert.deepEqual(await problems(plan({ top, unit })), []);
  // Another trusted contract before it in the entrypoint's fold, opening with the same attribute, is a different block.
  const audit = "```rust\n#[verifier::external_body]\n// TRUSTED: the audit log is outside the proofs.\npub fn log_renewal(loan: &Loan)\n    ensures\n        true,\n```";
  const auditLink = `[\`src/audit.rs:2-6\`](${at("src/audit.rs")}#L2-L6)`;
  const both = `${fold("Formal spec", loansLink, entrypoint, auditLink, audit, mailerLink, mailer)}\n\n${entrypointModel()}`;
  assert.deepEqual(await problems(plan({ top: both, unit })), [], "each block matches its own in the entrypoint's fold");
  assert.deepEqual(await problems(plan({ unit })), [{ at: atTop, problem: "annotation-missing", found: titles.spec }],
    "a fold that opens with the entrypoint's contract has the entrypoint's fold show every contract it annotates");
  // An entrypoint Verus trusts is shown so too, for an invariant only tests that run the code check.
  const trusted = entrypoint.replace("```rust\n", "```rust\n// TRUSTED: the loan store is not verified.\n#[verifier::external_body]\n");
  const passed = "```gherkin\n@unit @passed\nScenario: a loan due on day 10 renewed on day 3 is due on day 24\n  Given a loan due on day 10\n  When  renew_loan runs on day 3\n  Then  the loan is due on day 24\n```";
  const assumedEntrypoint = { top: renewing(trusted).top, spec: spec(formalSpec(trusted), passed) };
  assert.deepEqual(await problems(plan(assumedEntrypoint)), []);
});

// With the repository, an invariant its tests alone check shows the code whose comment is its sentence, and a contract
// on its entrypoint with no invariant comments at all is asked about, never refused.
test("in the repository, a contract or a model whose comment is a tested invariant's sentence makes its fold show it", { skip: needsNativeAddon }, async () => {
  const mailer = "verus! {\n#[verifier::external_body]\npub fn send_renewal_email(loan: &Loan) -> (sent: u64)\n    ensures\n        // The renewal email is sent once.\n        sent == 1,\n{\n    1\n}\n}\n";
  assert.deepEqual(await testProblems(plan(), { "src/mailer.rs": mailer }), [
    { at: titles.unit, problem: "formal", found: "stated", expected: "src/mailer.rs:5" },
  ]);
  // The comment's first letter may be lower case, as the sentence compares, whatever word the search looks for.
  const lowercase = mailer.replace("// The renewal email is sent once.", "// notifications of a renewal go out once");
  const notified = plan({ unit: parts.unit.replaceAll(titles.unit, "Notifications of a renewal go out once") })
    .replace(`  - ${titles.unit}.`, "  - Notifications of a renewal go out once.");
  assert.deepEqual(await testProblems(notified, { "src/mailer.rs": lowercase }), [
    { at: "Notifications of a renewal go out once", problem: "formal", found: "stated", expected: "src/mailer.rs:5" },
  ], "a comment that opens in lower case");
  const model = "---- MODULE Mail ----\n\\* The loan page shows the new due date after a renewal\nShown == TRUE\n====\n";
  assert.deepEqual(await testProblems(plan(), { "models/tla/Mail.tla": model }), [
    { at: titles.browser, problem: "formal", found: "stated", expected: "models/tla/Mail.tla:2" },
  ], "a model's comment states an invariant too");
  const message = planShapeMessage(await testProblems(plan(), { "src/mailer.rs": mailer }));
  assert.match(message, /show the code at `src\/mailer\.rs:5`, whose comment is this invariant's sentence, under "\*\*Formal spec\*\*" or "\*\*Formal model\*\*" in its fold/);
  // A probe's copy of the entrypoint, its contract unannotated, raises no question while the real one is annotated.
  const probe = entrypoint.replace(/^```rust\n|\n```$/g, "").replace(/ *\/\/ [^\n]*\n/g, "").concat("\n{\n    unimplemented!()\n}\n");
  const probed = await loanRepository({ "plans/loans/probe/src/lib.rs": probe });
  try {
    assert.equal((await planTestProblems(plan(), { repo: probed, planDir: probed })).questions, undefined);
  } finally {
    await rm(probed, { recursive: true, force: true });
  }
  // A contract with no invariant comments may state the invariant: the check asks, and the plan still passes.
  const bare = entrypoint.replace(/^```rust\n|\n```$/g, "").replace(/ *\/\/ [^\n]*\n/g, "").concat("\n{\n    unimplemented!()\n}\n");
  const dir = await loanRepository({ "src/loans.rs": bare });
  try {
    const { problems: found, questions } = await planTestProblems(plan(), { repo: dir, planDir: dir });
    assert.deepEqual(found, []);
    assert.deepEqual(questions, [titles.unit, titles.browser].map(title =>
      `"${title}": \`src/loans.rs:1\` has a contract with no invariant comments; does it state this invariant? If it does, write the invariant's sentence above the clause that states it, and show the contract in this invariant's fold.`));
    const check = await checkPlan(plan(), undefined, { tests: { repo: dir, planDir: dir } });
    assert.equal(planFails(check), false, "a question never refuses the plan");
    assert.match(planCheckMessage(check), /Check these 2 before building:\n- "The renewal email is sent once": `src\/loans\.rs:1` has a contract with no invariant comments/);
    // pdd-kit tool plan check, which alone prints the questions, passes the plan and prints them after its verdict.
    await writeFile(join(dir, "plan.md"), plan());
    const out: string[] = [];
    const io = { out: (text: string) => out.push(text), err: (text: string) => out.push(text) };
    assert.equal(await runTool("plan", "check", ["--repo", dir, join(dir, "plan.md")], io), 0, out.join(""));
    assert.match(out.join(""), /plan\.md: it has create-plan-artifact's shape: [^\n]*\nCheck these 2 before building:\n- "The renewal email is sent once"/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// Review of the fold per invariant: each invariant's fold shows the entrypoint's own contract as the entrypoint's fold
// does, matched by the function it declares, so a changed signature never hides a weakened contract.
test("an invariant's fold that changes the entrypoint's signature and weakens its contract is refused", { skip: needsNativeAddon }, async () => {
  const weakened = entrypoint.replace("-> (r: Result<(), RenewError>)", "-> ()").replace("renew_post(*old(loan), *loan, today, r),", "true,");
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(weakened)) })), [
    { at: atSpec, problem: "annotation-view", found: "pub fn renew_loan(loan: &mut Loan, today: Day) -> ()" },
  ]);
});

// An invariant a callee's contract states, such as a trusted piece's, quotes that contract alone under its entrypoint:
// the entrypoint's fold annotates the entrypoint's own contract.
test("an invariant whose formal spec quotes only the callee contract that states it passes under a proved entrypoint", { skip: needsNativeAddon }, async () => {
  const mailer = [
    "```rust",
    "// TRUSTED: the mail service is outside the proofs.",
    "#[verifier::external_body]",
    "pub fn send_renewal_email(loan: &Loan) -> (sent: u64)",
    "    ensures",
    `        // ${titles.unit}`,
    "        sent == 1,",
    "```",
  ].join("\n");
  const quoted = `**Formal spec**\n\n[\`src/mailer.rs:4-9\`](${at("src/mailer.rs")}#L4-L9)\n\n${mailer}\n\n**Tests**`;
  const unit = parts.unit.replace("**Tests**", quoted);
  assert.deepEqual(await problems(plan({ unit })), []);
  // A callee that doesn't carry the invariant's sentence is still another function than the entrypoint.
  const silent = unit.replace(`        // ${titles.unit}\n`, "");
  assert.deepEqual(await problems(plan({ unit: silent })), [
    { at: atTop, problem: "annotation-missing", found: titles.spec },
    { at: titles.unit, problem: "annotation-missing", found: "TRUSTED: the mail service is outside the proofs." },
    { at: titles.unit, problem: "other-function", found: "send_renewal_email" },
  ]);
});

// Only an invariant the proofs assume, which tests that run the code check, may quote a callee's contract alone: a
// proved invariant shows the entrypoint's own contract, and a spec function's comment is no callee's promise.
test("a proved invariant quoting a stand-in callee, or a spec function's comment, is refused", { skip: needsNativeAddon }, async () => {
  const standIn = [
    "```rust",
    "#[verifier::external_body]",
    "pub fn renew_helper(loan: &mut Loan, today: Day) -> (r: bool)",
    "    ensures",
    `        // ${titles.spec}`,
    "        r == true,",
    "```",
  ].join("\n");
  const quoted = `**Formal spec**\n\n[\`src/loans.rs:50-56\`](${at("src/loans.rs")}#L50-L56)\n\n${standIn}`;
  assert.deepEqual(await problems(plan({ spec: spec(quoted) })), [
    { at: atSpec, problem: "other-function", found: "renew_helper" },
  ], "a @test @proved invariant never rests on a callee's contract alone");
  // An assumed invariant's fold that opens with the entrypoint's contract, its sentence only in a spec function's
  // definition comment, is no callee's: the entrypoint's fold must annotate it.
  const definition = `[\`spec/loans.rs:1-3\`](${at("spec/loans.rs")}#L1-L3)\n\n\`\`\`rust\n/// ${titles.unit}\npub open spec fn sent_once(n: u64) -> bool { n == 1 }\n\`\`\``;
  const unitView = entrypoint.replace(`        // ${titles.spec}\n`, "");
  const unit = parts.unit
    .replace("**Tests**", `**Formal spec**\n\n[\`src/loans.rs:12-20\`](${at("src/loans.rs")}#L12-L20)\n\n${unitView}\n\n${definition}\n\n**Tests**`);
  assert.deepEqual(await problems(plan({ unit })), [
    { at: atTop, problem: "annotation-missing", found: titles.spec },
    { at: titles.unit, problem: "annotation-missing", found: titles.unit },
  ]);
  // An entrypoint whose invariants are all assumed callees' needs no fold of its own.
  const mailer = "```rust\n// TRUSTED: the mail service is outside the proofs.\n#[verifier::external_body]\npub fn send_renewal_email(loan: &Loan) -> (sent: u64)\n    ensures\n        // The renewal email is sent once\n        sent == 1,\n```";
  const callee = parts.unit
    .replace("**Tests**", `**Formal spec**\n\n[\`src/mailer.rs:4-9\`](${at("src/mailer.rs")}#L4-L9)\n\n${mailer}\n\n**Tests**`);
  const onlyCallees = plan().replace("# Glossary", `${closing("### `POST /mail` → [`notify`](" + at("src/mail.rs") + "#L1-L9)", titles.unit, "@integration @planned\nScenario: x\n  Given a\n  When  b\n  Then  c").replace(/<details>[^]*<\/details>/, callee)}# Glossary`);
  assert.deepEqual((await problems(onlyCallees)).filter(({ problem }) => problem === "entrypoint-fold"), [], "no fold of its own for an entrypoint whose invariants a callee states");
});

// A scenario carries one status, of its own kind: a `@test` is proved, checked, refuted or planned, and a test that
// runs the code passed, failed or planned.
test("a status of the other kind, or two statuses on one scenario, is refused", { skip: needsNativeAddon }, async () => {
  const kind = proved.replace("@test @proved @spot_overdue_refused", "@test @passed @spot_overdue_refused");
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(), kind) })), [
    { at: atSpec, problem: "status", found: "@test @passed" },
  ]);
  const unit = parts.unit.replace("@integration @planned", "@integration @proved");
  assert.deepEqual(await problems(plan({ unit })), [{ at: titles.unit, problem: "status", found: "@integration @proved" }]);
  const twice = proved.replace("@test @proved @spot_overdue_refused", "@test @proved @planned @spot_overdue_refused");
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(), twice) })), [{ at: atSpec, problem: "status", found: "@proved @planned" }]);
  const { problems: found } = await planShapeProblems(plan({ unit }));
  assert.match(planShapeMessage(found), /a test that runs the code is `@passed`, `@failed` or `@planned`/);
  // A status alone says nothing of what checked the test: each scenario carries its kind.
  const bare = proved.replace("@test @proved @spot_overdue_refused", "@proved");
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(), bare) })), [{ at: atSpec, problem: "status", found: "@proved" }]);
  assert.match(planShapeMessage((await planShapeProblems(plan({ spec: spec(formalSpec(), bare) }))).problems), /the scenario tagged @proved carries no kind: tag it `@test`, or the kind of test that runs the code/);
});

// PAL's C writes a contract's clauses around the declarator, and a comment as `/* … */`: the question about an
// entrypoint's contract with no invariant comments reads them all.
test("in the repository, PAL's clauses and block comments around an entrypoint's declarator are read for the question", { skip: needsNativeAddon }, async t => {
  if (!await withToolSource(t, palSource)) return;
  const asked = async (c: string) => {
    const bare = entrypoint.replace(/^```rust\n|\n```$/g, "").replace(/ *\/\/ [^\n]*\n/g, "").replace(/ +(?:requires|ensures)[^]*$/, "").concat("\n{\n    unimplemented!()\n}\n");
    const dir = await loanRepository({ "src/loans.rs": bare, "src/renew.c": c });
    try {
      return (await planTestProblems(plan(), { repo: dir, planDir: dir })).questions ?? [];
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };
  const above = "#include <pal.h>\n_requires(loan != 0)\n_ensures(return == 0)\nint renew_loan(struct loan *loan, int today);\n";
  assert.deepEqual((await asked(above)).map(question => question.split("`")[1]), ["src/renew.c:4", "src/renew.c:4"], "clauses above the declarator");
  const annotated = `#include <pal.h>\n_requires(loan != 0)\n/* ${titles.spec} */\n_ensures(return == 0)\nint renew_loan(struct loan *loan, int today);\n`;
  assert.deepEqual(await asked(annotated), [], "a block comment above the clause states an invariant");
  const below = "#include <pal.h>\nint renew_loan(struct loan *loan, int today)\n  _requires(loan != 0)\n  _ensures(return == 0);\n";
  assert.deepEqual((await asked(below)).map(question => question.split("`")[1]), ["src/renew.c:2", "src/renew.c:2"], "clauses after the declarator");
});

// A contract several headings show, such as a handler listed both alone and with the other routes it shares rules with,
// carries the sentences of the invariants under each: each heading's own fold shows them all.
test("a contract shown under two headings carries both headings' invariants, and each heading's fold reads them", { skip: needsNativeAddon }, async () => {
  const kept = "A renewal keeps the loan's book";
  const stacked = entrypoint.replace(`// ${titles.spec}`, `// ${titles.spec}\n        // ${kept}`);
  const second = fold(kept, sketch("Loan l-1 of book b-1 is renewed on day 3 and is still of book b-1."), formalSpec(entrypoint.replace(titles.spec, kept)), "**Tests**",
    "```gherkin\n@test @proved @spot_book_kept\nScenario: a renewed loan keeps its book b-1\n  Given a loan of book b-1 due on day 10\n  When  renew_loan runs on day 3\n  Then  the loan is still of book b-1\n```");
  const heading = `## 2. \`renew_loan\` with the books → [\`renew_loan\`](${at("src/loans.rs")}#L12-L40)`;
  const shared = plan({ top: `${entrypointSpec(stacked)}\n\n${entrypointModel()}`, spec: spec(formalSpec(entrypoint)) })
    .replace("# Glossary", `${heading}\n\n- **Description:** The same call, for the book it lends.\n\n### Formal Spec\n\n${entrypointSpec(stacked)}\n\n### Invariants\n\n${second}\n\n# Glossary`)
    .replace("  - `POST /loans/{id}/renew` → `renew_loan`: The loan page asks to renew a loan.", "  - `POST /loans/{id}/renew` → `renew_loan`: The loan page asks to renew a loan.\n  - `renew_loan` with the books → `renew_loan`: The same call, for the book it lends.");
  assert.deepEqual(await problems(shared), []);
  const reworded = shared.replaceAll(`// ${kept}`, "// The book stays");
  const unknown = `${titles.spec} The book stays`;
  assert.deepEqual((await problems(reworded)).filter(({ problem }) => problem === "annotation-unknown").map(({ found }) => found), [unknown, unknown],
    "a comment that is no invariant of the plan is still refused, under each heading");
});

/** The loan repository's tests file, as `loanRepository` writes it. */
async function loanTestsFile(): Promise<string> {
  const dir = await loanRepository();
  try {
    return await readFile(join(dir, "tests/loans.rs"), "utf8");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// The owner's request (December 2026): "change summary to include only **What it does:** and **Entrypoints:**", and
// "under each number entrypoint number is a 1 sentence desc of the entrypoint identical to the "Summary" section". What
// the proofs assume stays in the Glossary's Trusted Computing Base, and each invariant's fold shows how it is checked.
test("the Summary is its two labelled bullets in order, and any other bullet or a paragraph there is refused", { skip: needsNativeAddon }, async () => {
  const paragraph = "A member renews a loan that isn't overdue, and Verus checks that the due date moves 14 days later.";
  assert.deepEqual(await problems(plan({ summary: paragraph })), [
    { at: "Summary", problem: "summary-prose", found: "A member renews a loan that isn't overdue, and Verus checks that the due date..." },
    { at: "Summary", problem: "summary-list", found: "" },
  ]);
  assert.deepEqual(await problems(plan({ summary: `The renewal queue is new this quarter.\n\n${parts.summary}` })), [
    { at: "Summary", problem: "summary-prose", found: "The renewal queue is new this quarter." },
  ], "the bullets come first");
  const swapped = parts.summary.replace("- **What it does:** a member renews a loan, which moves its due date.\n", "")
    .concat("\n- **What it does:** a member renews a loan, which moves its due date.");
  assert.deepEqual(await problems(plan({ summary: swapped })), [
    { at: "Summary", problem: "summary-list", found: "Entrypoints, What it does" },
  ]);
  // An older plan's other bullets are each named, so the writer takes them out.
  const older = `${parts.summary}\n- **What it promises:**\n  - A loan that isn't overdue is due 14 days later.\n- **How it's checked:** Verus checks \`renew_loan\`.\n- **What the proofs assume:** the mailer.`;
  assert.deepEqual(await problems(plan({ summary: older })), [
    { at: "Summary", problem: "summary-label", found: "What it promises" },
    { at: "Summary", problem: "summary-label", found: "How it's checked" },
    { at: "Summary", problem: "summary-label", found: "What the proofs assume" },
  ]);
  assert.deepEqual(await problems(plan({ summary: `${parts.summary}\n- Loans renew online.` })), [
    { at: "Summary", problem: "summary-label", found: "Loans renew online." },
  ]);
  const { problems: labelled } = await planShapeProblems(plan({ summary: older }));
  assert.match(planShapeMessage(labelled), /- "Summary": take "\*\*What it promises:\*\*" out of the Summary, which holds only "\*\*What it does:\*\*" and "\*\*Entrypoints:\*\*": what the proofs assume is the Glossary's Trusted Computing Base, and each invariant's fold shows how it is checked/);
  const { problems: found } = await planShapeProblems(plan({ summary: paragraph }));
  assert.match(planShapeMessage(found), /open the Summary with its bullets, and move "A member renews a loan[^"]*" into them or after them: "\*\*What it does:\*\*" and "\*\*Entrypoints:\*\*", in that order, with each entrypoint a bullet under "\*\*Entrypoints:\*\*": its heading's text after the number, a colon, and its Description word for word/);
});

/** A second entrypoint's heading, its Description and one fold under it. */
const closing = (heading: string, title: string, scenario: string, number = 2, description = "The loan page closes a loan.") =>
  `${heading.replace(/^### /, `## ${number}. `)}\n\n- **Description:** ${description}\n\n### Invariants\n\n${fold(title, sketch(`${title}, on one loan.`), "**Tests**", `\`\`\`gherkin\n${scenario}\n\`\`\``)}\n\n`;

// The Summary names the entrypoints, each as its heading writes it after its number, so the reader finds each one below,
// then its Description, word for word, as the entrypoint's own bullet says it.
test("the Summary's Entrypoints bullet names each entrypoint heading and its Description word for word, and nothing else", { skip: needsNativeAddon }, async () => {
  const missing = parts.summary.replace("  - `POST /loans/{id}/renew` → `renew_loan`: The loan page asks to renew a loan.", "  - `renew_loan`: The loan page asks to renew a loan.");
  assert.deepEqual(await problems(plan({ summary: missing })), [
    { at: "Summary", problem: "summary-entrypoint", found: atEntry },
    { at: "Summary", problem: "summary-other-entrypoint", found: "`renew_loan`" },
  ]);
  const linked = parts.summary.replace("→ `renew_loan`:", `→ [\`renew_loan\`](${at("src/loans.rs")}#L12-L40):`);
  assert.deepEqual((await problems(plan({ summary: linked }))).map(({ problem }) => problem), ["summary-entrypoint", "summary-other-entrypoint"],
    "a link in the Summary's name isn't the heading's code span");
  const second = plan().replace("# Glossary", `${closing("### `DELETE /loans/{id}` → `close_loan`", "A closed loan stays closed", "@unit @planned\nScenario: closing twice\n  Given a closed loan\n  When  it is closed again\n  Then  it stays closed")}# Glossary`);
  assert.deepEqual(await problems(second), [{ at: "Summary", problem: "summary-entrypoint", found: "`DELETE /loans/{id}` → `close_loan`" }]);
  const named = second.replace("asks to renew a loan.\n", "asks to renew a loan.\n  - `DELETE /loans/{id}` → `close_loan`: The loan page closes a loan.\n");
  assert.deepEqual(await problems(named), [], "each entrypoint named, with its own Description");
  const unnamed = parts.summary.replace(/- \*\*Entrypoints:\*\*\n {2}- [^\n]*/, "");
  assert.deepEqual(await problems(plan({ summary: unnamed })), [
    { at: "Summary", problem: "summary-list", found: "What it does" },
  ]);
  const { problems: found } = await planShapeProblems(plan({ summary: missing }));
  assert.match(planShapeMessage(found), /name the entrypoint `POST \/loans\/\{id\}\/renew` → `renew_loan` in the Summary's "\*\*Entrypoints:\*\*" bullet, as its "##" heading writes it after its number, then a colon and its Description, word for word/);
  // The entry's sentence is the Description, word for word; only how its lines wrap may differ.
  const reworded = parts.summary.replace(": The loan page asks to renew a loan.", ": The loan page renews a loan.");
  assert.deepEqual(await problems(plan({ summary: reworded })), [
    { at: "Summary", problem: "summary-description", found: "The loan page renews a loan." },
  ]);
  const { problems: differs } = await planShapeProblems(plan({ summary: reworded }));
  assert.match(planShapeMessage(differs), /- "Summary": end the Summary's entry for `POST \/loans\/\{id\}\/renew` → `renew_loan` with its Description, word for word: "The loan page asks to renew a loan\."; the entry reads "The loan page renews a loan\."/);
  assert.deepEqual(await problems(plan({ summary: parts.summary.replace(": The loan page", ":") + "" })).then(found => found.map(({ problem }) => problem)), ["summary-description"],
    "an entry with no sentence after its name");
  const wrapped = parts.summary.replace(": The loan page asks to renew a loan.", ": The loan page asks\n    to renew a loan.");
  assert.deepEqual(await problems(plan({ summary: wrapped })), [], "an entry that wraps onto a second line");
});

// Each entrypoint opens with its one-sentence Description, right under its heading, which the Summary repeats.
test("each entrypoint has one Description right under its heading: one sentence that ends with a period", { skip: needsNativeAddon }, async () => {
  const description = (text: string) => plan({ description: `- **Description:** ${text}` });
  assert.deepEqual(await problems(plan({ description: "" })), [{ at: atEntry, problem: "entrypoint-description", found: "" }]);
  const { problems: missing } = await planShapeProblems(plan({ description: "" }));
  assert.match(planShapeMessage(missing), /- "`POST \/loans\/\{id\}\/renew` → `renew_loan`": give the entrypoint its Description, one bullet right under its heading, before its "###" subsections: "- \*\*Description:\*\* <one sentence on what it does for its caller>", which the Summary repeats/);
  assert.deepEqual(await problems(description("The loan page asks to renew a loan. It moves the due date.")), [
    { at: atEntry, problem: "entrypoint-description", found: "The loan page asks to renew a loan. It moves the due date." },
    { at: "Summary", problem: "summary-description", found: "The loan page asks to renew a loan." },
  ]);
  assert.deepEqual(await problems(description("The loan page asks to renew a loan").replace(": The loan page asks to renew a loan.", ": The loan page asks to renew a loan")), [
    { at: atEntry, problem: "entrypoint-description", found: "The loan page asks to renew a loan" },
  ], "a Description ends with a period");
  const twice = plan({ description: `${parts.description}\n- **Description:** The loan page renews a loan.` });
  assert.deepEqual(await problems(twice), [{ at: atEntry, problem: "entrypoint-description", found: "The loan page renews a loan." }]);
  const { problems: second } = await planShapeProblems(twice);
  assert.match(planShapeMessage(second), /keep one Description for the entrypoint; take out the second, "The loan page renews a loan\."/);
  const late = plan({ description: "" }).replace("### Invariants\n", `### Invariants\n\n${parts.description}\n`);
  assert.deepEqual(await problems(late), [{ at: atEntry, problem: "entrypoint-description", found: "The loan page asks to renew a loan." }]);
  const { problems: placed } = await planShapeProblems(late);
  assert.match(planShapeMessage(placed), /move the entrypoint's Description right under its heading, before its "###" subsections/);
  // An abbreviation or a number inside the sentence doesn't end it, and the colon may sit outside the bold.
  assert.deepEqual(await problems(description("The loan page asks to renew a loan, e.g. one due on day 10.").replace(": The loan page asks to renew a loan.", ": The loan page asks to renew a loan, e.g. one due on day 10.")), []);
  assert.deepEqual(await problems(plan({ description: "- **Description**: The loan page asks to renew a loan." })), []);
});

test("a Description is one sentence whatever its abbreviations, and two sentences or a lone period are refused", { skip: needsNativeAddon }, async () => {
  const described = (text: string) => plan({
    description: `- **Description:** ${text}`,
    summary: parts.summary.replace(": The loan page asks to renew a loan.", `: ${text}`),
  });
  for (const text of ["The loan page renews a loan for cards, e.g. Visa.", "The loan page renews a loan in U.S. dollars.", "The loan page calls `Loan. Renew` once.", "The loan page renews loan v1.2 (the newest)."]) {
    assert.deepEqual(await problems(described(text)), [], text);
  }
  for (const text of ["Renews loan l-1. pdd-kit keeps it open.", "Renews a loan! It moves the due date.", ".", "..."]) {
    assert.deepEqual((await problems(described(text))).map(({ problem }) => problem), ["entrypoint-description"], text);
  }
});

test("the Summary's entries and the entrypoint headings pair one to one, a heading with a colon included", { skip: needsNativeAddon }, async () => {
  const entry = "  - `POST /loans/{id}/renew` → `renew_loan`: The loan page asks to renew a loan.";
  const twice = parts.summary.replace(entry, `${entry}\n${entry}`);
  const { problems: duplicated } = await planShapeProblems(plan({ summary: twice }));
  assert.deepEqual(duplicated.map(({ problem, expected }) => ({ problem, expected })), [{ problem: "summary-other-entrypoint", expected: "again" }]);
  assert.match(planShapeMessage(duplicated), /take the second entry for `POST \/loans\/\{id\}\/renew` → `renew_loan` out of the Summary's "\*\*Entrypoints:\*\*" bullet: each entrypoint's heading has one entry/);
  // Two entrypoints whose headings read the same: each needs its own entry, compared with its own Description.
  const heading = "### `POST /loans/{id}/renew` → `renew_loan`";
  const again = plan().replace("# Glossary", `${closing(heading, "A closed loan stays closed", "@unit @planned\nScenario: closing twice\n  Given a closed loan\n  When  it is closed again\n  Then  it stays closed")}# Glossary`);
  assert.deepEqual(await problems(again), [{ at: "Summary", problem: "summary-entrypoint", found: atEntry }], "the second heading has no entry");
  const both = again.replace(`${entry}\n`, `${entry}\n  - \`POST /loans/{id}/renew\` → \`renew_loan\`: The loan page closes a loan.\n`);
  assert.deepEqual(await problems(both), [], "each entry goes with its own heading's Description");
  const swapped = again.replace(`${entry}\n`, `  - \`POST /loans/{id}/renew\` → \`renew_loan\`: The loan page closes a loan.\n${entry}\n`);
  assert.deepEqual((await problems(swapped)).map(({ problem }) => problem), ["summary-description", "summary-description"]);
  // A plain-text caller with a colon: the entry is read against the whole heading.
  const colon = plan().replace("## 1. `POST /loans/{id}/renew`", "## 1. Renew: early → `POST /loans/{id}/renew`")
    .replace("  - `POST /loans/{id}/renew` → `renew_loan`:", "  - Renew: early → `POST /loans/{id}/renew` → `renew_loan`:");
  assert.deepEqual(await problems(colon), []);
});

// The owner's rules (December 2026): what a member adds stays where they put it, anywhere in the plan, and the checks
// accept it. So a member's note may stand between a heading and its Description, or before an invariant's diagram, and
// a note's own list is part of it; a labelled Summary bullet after a member's addition is still the Summary's own.
test("a member's note keeps its list and its place, and a Summary bullet after a member's addition is still refused", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan({ entry: "**Note:** two things to check:\n- the due day\n- the email" })), [], "a note's own list");
  assert.deepEqual(await problems(plan({ entry: "**Note:** two things to check.\n\n- the due day" })), [
    { at: atEntry, problem: "prose", found: "- the due day" },
  ], "a bare list after the note is the plan's");
  const note = "**Note:** the loan desk asked for this entrypoint first.";
  assert.deepEqual(await problems(plan({ description: `${note}\n\n${parts.description}` })), [], "a note between the heading and its Description");
  assert.deepEqual(await problems(plan({ unit: parts.unit.replace("</summary>\n\n", `</summary>\n\n${note}\n\n`) })), [], "a note before the fold's diagram");
  const overview = "```mermaid\nflowchart LR\n    Member --> Renew\n```\n\n**Caption:** One renewal.";
  assert.deepEqual(await problems(plan({ summary: `${parts.summary}\n\n${overview}\n\n- an aside the member listed\n- **Note:** and a labelled one` })), [], "a member's list after the bullets");
  assert.deepEqual(await problems(plan({ summary: `${parts.summary}\n\n${note}\n\n- **What it promises:** a loan moves 14 days.` })), [
    { at: "Summary", problem: "summary-label", found: "What it promises" },
  ]);
  assert.deepEqual(await problems(plan({ summary: `${parts.summary}\n\n${overview}\n\n- **How it's checked:** Verus.` })), [
    { at: "Summary", problem: "summary-label", found: "How it's checked" },
  ]);
  // However the member's note and the bullet after it are laid out: no blank line, an indent, a number.
  for (const after of ["**Note:** Keep.\n- **What it promises:** Extra.", "**Note:** Keep.\n\n  - **What it promises:** Extra.", "**Note:** Keep.\n\n1. **What it promises:** Extra."]) {
    assert.deepEqual(await problems(plan({ summary: `${parts.summary}\n\n${after}` })), [
      { at: "Summary", problem: "summary-label", found: "What it promises" },
    ], after);
  }
  assert.deepEqual(await problems(plan({ summary: `${parts.summary}\n\n1. **What it promises:** Extra.` })), [
    { at: "Summary", problem: "summary-label", found: "What it promises" },
  ], "a numbered bullet right after the Summary's own");
  assert.deepEqual(await problems(plan({ summary: `${parts.summary}\n\n**Note:** before release:\n- **Scope:** Test in staging first.` })), [], "a member's own labels stay");
  const { problems: twice } = await planShapeProblems(plan({ summary: `${parts.summary}\n\n${note}\n\n- **What it does:** a member renews a loan.` }));
  assert.deepEqual(twice.map(({ problem, found, expected }) => ({ problem, found, expected })), [{ problem: "summary-label", found: "What it does", expected: "again" }]);
  assert.match(planShapeMessage(twice), /keep the Summary's "\*\*What it does:\*\*" bullet once, in its two bullets at the top, and take out the one after what a member added/);
});

test("a plan saved with Windows line endings reads as the same plan", { skip: needsNativeAddon }, async () => {
  for (const text of [plan(), plan({ description: "" }), plan({ summary: parts.summary.replace("asks to renew", "renews") })]) {
    const unix = await checkPlan(text);
    const windows = await checkPlan(text.replace(/\n/g, "\r\n"));
    assert.deepEqual(windows.shape, unix.shape);
  }
});

test("the Summary may hold a Still open line, may be a draft, and reads a list however it is indented", { skip: needsNativeAddon }, async () => {
  const open = `${parts.summary}\n\nStill open: does a renewal on the due day count? Until someone answers, the plan assumes it does.`;
  assert.deepEqual(await problems(plan({ summary: open })), []);
  assert.deepEqual(await problems(plan({ summary: "Not written yet." })), []);
  const indented = parts.summary.replaceAll("\n  - ", "\n    - ").replace("**What it does:**", "**What it does**:");
  assert.deepEqual(await problems(plan({ summary: indented })), [], "deeper indents and a colon outside the bold read the same");
});

// The owner's decision (December 2026): "Allow user additions with their interactions, so additional diagrams are fine".
// The Summary opens with its bullets and takes what a user adds after them; a diagram or a picture is welcome in an
// invariant's fold.
test("what a user adds stays: a diagram and its text after the Summary's bullets, and more pictures in an invariant's fold", { skip: needsNativeAddon }, async () => {
  const overview = "```mermaid\nflowchart LR\n    Member --> Renew[\"renew_loan\"]\n    classDef proved fill:#d4f4d4\n    class Renew proved\n```";
  const legend = "**Caption:** One renewal, left to right. Green: proved with Verus.";
  const added = `${parts.summary}\n\nThe picture follows one renewal.\n\n${overview}\n\n${legend}\n\nThe key idea: the due date moves only for a loan that isn't overdue.`;
  assert.deepEqual(await problems(plan({ summary: added })), []);
  assert.deepEqual(await problems(plan({ summary: `${overview}\n\n${legend}\n\n${parts.summary}` })), [
    { at: "Summary", problem: "summary-prose", found: "a diagram that starts \"flowchart LR\"" },
  ], "the bullets come first");
  assert.deepEqual(await problems(plan({ summary: `${overview}\n\n${legend}` })), [
    { at: "Summary", problem: "summary-prose", found: "a diagram that starts \"flowchart LR\"" },
    { at: "Summary", problem: "summary-list", found: "" },
  ]);
  const pictured = fold(titles.spec, diagram, overview, legend,
    "![The loan page after a renewal](renewed.png)\n**Caption:** The loan page after a renewal shows due on day 24.", formalSpec(), "**Tests**", proved);
  assert.deepEqual(await problems(plan({ spec: pictured })), []);
});

// The owner's request (December 2026): every figure has a caption readers understand, labelled "Caption:" as the
// Summary's bullets are: the line right under the figure, naming the figure's colors.
test("every figure has a **Caption:** line right under it, and the caption is part of the figure", { skip: needsNativeAddon }, async () => {
  const bare = diagram.replace(/\n\n\*\*Caption:\*\* A member renews[^]*$/, "");
  const uncaptioned = fold(titles.spec, bare, formalSpec(), "**Tests**", proved);
  assert.deepEqual(await problems(plan({ spec: uncaptioned })), [{ at: atSpec, problem: "caption", found: "the diagram that starts \"stateDiagram-v2\"" }]);
  const image = (after: string) => plan({ spec: fold(titles.spec, diagram, `![The loan page after a renewal](renewed.png)${after}`, formalSpec(), "**Tests**", proved) });
  assert.deepEqual(await problems(image("")), [{ at: atSpec, problem: "caption", found: "the image \"![The loan page after a renewal](renewed.png)\"" }]);
  assert.deepEqual(await problems(image("\n\n**Caption:** The loan page after a renewal shows due on day 24.")), [], "a blank line between them, as canonical Markdown writes it");
  assert.deepEqual(await problems(image("\n**Caption**: The loan page after a renewal shows due on day 24.")), [], "the colon outside the bold, on the next line");
  assert.deepEqual(await problems(image("\n\n_The loan page after a renewal shows due on day 24._")), [
    { at: atSpec, problem: "caption", found: "the image \"![The loan page after a renewal](renewed.png)\"" },
    { at: atSpec, problem: "prose", found: "_The loan page after a renewal shows due on day 24._" },
  ], "a caption opens with its label");
  const { problems: found } = await planShapeProblems(plan({ spec: uncaptioned }));
  assert.match(planShapeMessage(found), /caption the diagram that starts "stateDiagram-v2": put a "\*\*Caption:\*\*" line right under it\./);
});

test("a heading over several entrypoints is named as it writes them, with its own Description", { skip: needsNativeAddon }, async () => {
  const shared = closing("### `POST /loans/{id}/renew`, `DELETE /loans/{id}` → `renew_loan`, `close_loan`", "A closed loan is never renewed",
    "@integration @planned\nScenario: renewing a closed loan\n  Given a closed loan\n  When  the member renews it\n  Then  it returns Closed", 2,
    "The loan page renews or closes a loan.");
  const close = closing("### `DELETE /loans/{id}` → `close_loan`", "A closed loan stays closed",
    "@unit @planned\nScenario: closing twice\n  Given a closed loan\n  When  it is closed again\n  Then  it stays closed");
  const named = "\n  - `DELETE /loans/{id}` → `close_loan`: The loan page closes a loan.";
  const sharedEntry = "\n  - `POST /loans/{id}/renew`, `DELETE /loans/{id}` → `renew_loan`, `close_loan`: The loan page renews or closes a loan.";
  const both = (entries: string) => plan({ summary: parts.summary.replace("asks to renew a loan.", `asks to renew a loan.${entries}`) })
    .replace("# Glossary", `${close}${shared.replace("## 2. ", "## 3. ")}# Glossary`);
  assert.deepEqual(await problems(both(named + sharedEntry)), []);
  assert.deepEqual(await problems(both(named)), [
    { at: "Summary", problem: "summary-entrypoint", found: "`POST /loans/{id}/renew`, `DELETE /loans/{id}` → `renew_loan`, `close_loan`" },
  ], "naming each of its entrypoints elsewhere doesn't name the heading");
});

// What a transform of a large plan asked (December 2026): a helper's contract after the entrypoint's in a formal spec.
test("a helper's contract in a formal spec passes", { skip: needsNativeAddon }, async () => {
  const helper = `\n\n[\`src/loans.rs:30-34\`](${at("src/loans.rs")}#L30-L34)\n\n\`\`\`rust\nfn overdue(loan: &Loan, today: Day) -> (r: bool)\n    ensures\n        r == (today > loan.due),\n\`\`\``;
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(entrypoint + helper)) })), []);
});

// The owner's rule (December 2026): "I also want the progressive annotations of the formal spec to have the same text
// (map to the stated invariants text instead of creating new text)". The comment above each promising clause is an
// invariant's fold title, word for word, so the reader sees which clause states the invariant they opened.
test("the entrypoint's own fold annotates every promise with its invariant's sentence, and each invariant's fold keeps its own alone", { skip: needsNativeAddon }, async () => {
  // A comment in new words: the entrypoint's fold names no invariant there, and the invariant's fold lacks its sentence.
  const reworded = entrypoint.replace(`// ${titles.spec}`, "// a loan that isn't overdue moves 14 days on");
  assert.deepEqual(await problems(plan(renewing(reworded))), [
    { at: atTop, problem: "annotation-unknown", found: "a loan that isn't overdue moves 14 days on" },
    { at: atTop, problem: "annotation-missing", found: "a loan that isn't overdue moves 14 days on" },
    { at: atSpec, problem: "annotation-view", found: "pub fn renew_loan(loan: &mut Loan, today: Day) -> (r: Result<(), RenewError>)" },
    { at: atSpec, problem: "annotation-other", found: "a loan that isn't overdue moves 14 days on" },
    { at: atSpec, problem: "annotation-missing", found: "a loan that isn't overdue moves 14 days on" },
  ]);
  const { problems: found } = await planShapeProblems(plan(renewing(reworded)));
  const message = planShapeMessage(found);
  assert.match(message, /write the invariant's sentence, "A loan that isn't overdue is due 14 days later", word for word as the comment above the clause that states it in its formal spec or model; the closest comment there reads "a loan that isn't overdue moves 14 days on"/);
  assert.match(message, /the comment "a loan that isn't overdue moves 14 days on" says what a clause promises, so it reads as one of the plan's invariants word for word; the closest invariant reads "A loan that isn't overdue is due 14 days later"/);
  // Two invariants on one clause: the entrypoint's fold stacks both, and each invariant's fold keeps its own.
  const kept = "A renewal keeps the loan's book";
  const stacked = entrypoint.replace(`// ${titles.spec}`, `// ${titles.spec}\n        // ${kept}`);
  const second = fold(kept, sketch("Loan l-1 of book b-1 is renewed on day 3 and is still of book b-1."), formalSpec(entrypoint.replace(titles.spec, kept)), "**Tests**",
    "```gherkin\n@test @proved @spot_book_kept\nScenario: a renewed loan keeps its book b-1\n  Given a loan of book b-1 due on day 10\n  When  renew_loan runs on day 3\n  Then  the loan is still of book b-1\n```");
  const twoInvariants = { top: `${entrypointSpec(stacked)}\n\n${entrypointModel()}`, spec: `${parts.spec}\n\n${second}` };
  assert.deepEqual(await problems(plan(twoInvariants)), []);
  assert.deepEqual(await problems(plan({ ...twoInvariants, spec: `${spec(formalSpec(stacked))}\n\n${second}` })), [
    { at: atSpec, problem: "annotation-view", found: "pub fn renew_loan(loan: &mut Loan, today: Day) -> (r: Result<(), RenewError>)" },
    { at: atSpec, problem: "annotation-other", found: `${titles.spec} ${kept}` },
  ], "an invariant's fold that keeps another invariant's comment");
  assert.deepEqual(await problems(plan({ ...twoInvariants, top: `${entrypointSpec()}\n\n${entrypointModel()}` })), [
    { at: atTop, problem: "annotation-missing", found: titles.spec },
    { at: kept, problem: "annotation-view", found: "pub fn renew_loan(loan: &mut Loan, today: Day) -> (r: Result<(), RenewError>)" },
  ], "an entrypoint's fold that leaves an invariant out");
  // A note, a wrapped sentence and a requires comment stay in both views.
  const note = entrypoint.replace("        renew_post(*old(loan), *loan, today, r),", "        renew_post(*old(loan), *loan, today, r),\n        // Note: Verus reads this clause only when the result is named.\n        loan.book == old(loan).book,");
  assert.deepEqual(await problems(plan(renewing(note))), [], "a note promises nothing");
  const wrapped = entrypoint.replace(`        // ${titles.spec}`, "        // A loan that isn't overdue is due\n        // 14 days later.");
  assert.deepEqual(await problems(plan(renewing(wrapped))), [], "a sentence wrapped over two lines, with its period");
  const requires = entrypoint.replace("// the loan is on file", "// callers pass a loan the store holds");
  assert.deepEqual(await problems(plan(renewing(requires))), [], "a requires comment says what callers make true, in its own words");
  // A helper in an invariant's fold keeps its own invariant's comment alone, too.
  const helper = (comment: string) => `\n\n[\`src/loans.rs:30-34\`](${at("src/loans.rs")}#L30-L34)\n\n\`\`\`rust\nfn overdue(loan: &Loan, today: Day) -> (r: bool)\n    ensures\n${comment}        r == (today > loan.due),\n\`\`\``;
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(entrypoint + helper(""))) })), []);
  assert.deepEqual(await problems(plan({ spec: spec(formalSpec(entrypoint + helper("        // True exactly when today is past the due day\n"))) })), [
    { at: atSpec, problem: "annotation-other", found: "True exactly when today is past the due day" },
  ], "a helper's own words leave the invariant's fold");
  // A model's sentence is a comment above the definition that states it, in both views.
  const renamed = modelLines.replace(`\\* ${titles.model}`, "\\* No renewal applies twice");
  assert.deepEqual(await problems(plan({ top: `${entrypointSpec()}\n\n${entrypointModel(renamed)}`, model: parts.model.replace(modelLines, renamed) })), [
    { at: "Formal model", problem: "annotation-missing", found: "No renewal applies twice" },
    { at: titles.model, problem: "annotation-missing", found: "No renewal applies twice" },
  ]);
});

test("each entrypoint whose invariants are checked formally opens with its own fold, before its first invariant", { skip: needsNativeAddon }, async () => {
  assert.deepEqual(await problems(plan({ top: entrypointModel() })), [
    { at: atEntry, problem: "entrypoint-fold", found: "" },
  ]);
  // In the plan's layout, the entrypoint's fold stands under its "### Formal Spec", before "### Invariants".
  const late = plan({ top: entrypointModel(), spec: `${parts.spec}\n\n${entrypointSpec()}` });
  assert.deepEqual(await problems(late), [{ at: atTop, problem: "subsection", found: `the fold "${atTop}"` }]);
  assert.match(planShapeMessage((await planShapeProblems(late)).problems), /move the fold "Formal spec" under the entrypoint's "### Formal Spec"/);
  const { problems: found } = await planShapeProblems(plan({ top: entrypointModel() }));
  assert.match(planShapeMessage(found), /add the fold "Formal spec" under the entrypoint's "### Formal Spec", before its "### Invariants": a link to the entrypoint's lines and its whole contract, the comment above each promising clause the sentence of the invariant it states/);
});

// Checks over many plans: a member's additions in every place they may stand, and the Summary's pairing with the
// headings.

/** What a member may add wherever they like: a captioned figure, or a paragraph opening with **Note:**. */
const additions: Record<string, string> = {
  note: "**Note:** Ana checks this on Fridays.",
  noteWithList: "**Note:** two things to check:\n- the due day\n- the email",
  figure: sketch("Ana's sketch of a renewal."),
};

/** Where a member may put it: each a way to rebuild the plan with the addition there. */
const places: Record<string, (add: string) => string> = {
  "after the Summary's bullets": add => plan({ summary: `${parts.summary}\n\n${add}` }),
  "under the entrypoint heading, before its Description": add => plan({ description: `${add}\n\n${parts.description}` }),
  "after the Description": add => plan({ description: `${parts.description}\n\n${add}` }),
  "under Invariants, before the first fold": add => plan({ entry: add }),
  "between two invariant folds": add => plan({ model: `${add}\n\n${parts.model}` }),
  "inside a fold, after its diagram": add => plan({ spec: [fold(titles.spec, diagram, add, formalSpec(), "**Tests**", proved), "", "Still open: which day counts as overdue? Until someone answers, the plan assumes the day after the due day."].join("\n") }),
  "inside a fold, after its tests": add => plan({ unit: parts.unit.replace(/\n<\/details>$/, `\n\n${add}\n\n</details>`) }),
};

test("a member's note or captioned figure, wherever they put it, adds no problem", { skip: needsNativeAddon }, async () => {
  const refused: string[] = [];
  for (const [what, add] of Object.entries(additions)) {
    for (const [where, build] of Object.entries(places)) {
      const found = await problems(build(add));
      if (found.length) refused.push(`${what} ${where}: ${JSON.stringify(found)}`);
    }
  }
  assert.deepEqual(refused, []);
});

/** A plan with one entrypoint per heading, each with its own Description and its own invariant folds. */
function plannedFor(headings: readonly { heading: string; description: string }[]) {
  const base = plan();
  const start = base.indexOf("## 1.");
  const end = base.indexOf("# Glossary");
  const section = base.slice(start, end);
  const sections = headings.map(({ heading, description }, index) => {
    let text = section
      .replace(/^## 1\. `POST \/loans\/\{id\}\/renew`/, `## ${index + 1}. ${heading}`)
      .replace(parts.description, `- **Description:** ${description}`);
    if (index) for (const title of Object.values(titles)) text = text.replaceAll(title, `${title} (part ${index + 1})`);
    return text;
  });
  const entries = headings.map(({ heading, description }) => `  - ${heading} → \`renew_loan\`: ${description}`);
  return { head: base.slice(0, start), sections, tail: base.slice(end), entries };
}
const assemble = (p: ReturnType<typeof plannedFor>, entries: readonly string[]) =>
  (p.head + p.sections.join("")).replace(/ {2}- `POST \/loans[^\n]*/, entries.join("\n")) + p.tail;

const headingPool = ["`POST /loans/{id}/renew`", "`GET /loans`", "Renew: early", "`a: b`", "`POST /loans/{id}/renew`"];
const descriptionPool = [
  "The loan page asks to renew a loan.",
  "The admin page renews any loan, e.g. Ana's loan.",
  "A member lists their loans in U.S. dollars.",
  "The loan page asks to renew a loan, then shows its new due day.",
];

test("the Summary's entries pair one to one with the headings, and dropping, repeating or rewording any one entry is refused at that heading", { skip: needsNativeAddon }, async () => {
  // One, two and three entrypoints, together with every heading and Description of the pools, and two entrypoints with
  // one heading.
  const plans = [
    [[0, 0]],
    [[1, 1], [2, 2]],
    [[0, 3], [3, 0], [4, 1]],
  ].map(chosen => chosen.map(([heading, description]) => ({ heading: headingPool[heading!]!, description: descriptionPool[description!]! })));
  for (const headings of plans) {
    const p = plannedFor(headings);
    const good = assemble(p, p.entries);
    const named = JSON.stringify(headings);
    assert.deepEqual(await problems(good), [], `a Summary built from the headings passes: ${named}`);
    for (let at = 0; at < headings.length; at++) {
      const edits: [string, string[]][] = [
        ["drop", p.entries.filter((_, index) => index !== at)],
        ["repeat", [...p.entries.slice(0, at + 1), p.entries[at]!, ...p.entries.slice(at + 1)]],
        ["reword", p.entries.map((entry, index) => index === at ? entry.replace(/ (\w+)\.$/, " $1 today.") : entry)],
      ];
      for (const [edit, entries] of edits) {
        const found = await problems(assemble(p, entries));
        assert.ok(found.some(({ at: where, problem }) => where === "Summary" && /^summary-/.test(problem)), `${edit} entry ${at} is refused: ${named} → ${JSON.stringify(found)}`);
      }
    }
  }
});

test("a Description after the entrypoint's own folds is out of its place, with or without their subsections", { skip: needsNativeAddon }, async () => {
  const bare = plan({ description: "" }).replace("### Formal Spec\n\n", "").replace("### Formal Model\n\n", "");
  const late = bare.replace("### Invariants\n", `${parts.description}\n\n### Invariants\n`);
  assert.notEqual(late, bare);
  const found = await problems(late);
  assert.ok(found.some(({ at: where, problem }) => where === atEntry && problem === "entrypoint-description"), JSON.stringify(found));
});

test("an invariant's fold that opens with prose, or with its diagram inside a fold, has no diagram of its own", { skip: needsNativeAddon }, async () => {
  const tests = ["**Tests**", "```gherkin", "@integration @planned", "Scenario: one renewal sends one email", "  Given a loan due on day 10 for ana@example.com", "  When  the member renews it twice in one second", "  Then  ana@example.com gets one email", "```"].join("\n");
  for (const opening of [
    "One renewal sends one email to the member.",
    ["<details>", "<summary>The email</summary>", "", sketch("One renewal of loan l-1 sends ana@example.com one email."), "", "</details>"].join("\n"),
  ]) {
    const found = await problems(plan({ unit: fold(titles.unit, opening, tests) }));
    assert.ok(found.some(({ at: where, problem }) => where === titles.unit && problem === "diagram"), JSON.stringify(found));
  }
});

test("a Description's abbreviations end no sentence anywhere in it, and nothing but a period ends it", { skip: needsNativeAddon }, async () => {
  const described = (text: string) => plan({
    description: `- **Description:** ${text}`,
    summary: parts.summary.replace(": The loan page asks to renew a loan.", `: ${text}`),
  });
  for (const text of ["E.g. the loan page asks to renew a loan.", "The loan page renews a loan, i.e. moves its due date."]) {
    assert.deepEqual(await problems(described(text)), [], text);
  }
  for (const text of [
    "The loan page renews loans, e.g. Visa. It moves the due date.",
    "The loan page renews loans, etc? It moves the due date.",
    "The loan page renews loan v1.2 for members",
  ]) {
    assert.deepEqual((await problems(described(text))).map(({ problem }) => problem), ["entrypoint-description"], text);
  }
});

test("a Summary entry wrapped over lines is read whole, and an Entrypoints bullet with no entries is refused", { skip: needsNativeAddon }, async () => {
  const wrapped = parts.summary.replace(": The loan page asks to renew a loan.", ": The loan page asks\n    to renew a loan.");
  assert.deepEqual(await problems(plan({ summary: wrapped })), []);
  const empty = parts.summary.replace("\n  - `POST /loans/{id}/renew` → `renew_loan`: The loan page asks to renew a loan.", "");
  assert.deepEqual(await problems(plan({ summary: empty })), [
    { at: "Summary", problem: "summary-list", found: "What it does, Entrypoints" },
    { at: "Summary", problem: "summary-entrypoint", found: atEntry },
  ]);
  // An unlabelled bullet wrapped onto a second line is named whole.
  assert.deepEqual(await problems(plan({ summary: `${parts.summary}\n- Loans renew\n  online.` })), [
    { at: "Summary", problem: "summary-label", found: "Loans renew online." },
  ]);
});

test("a colon inside a code span of the heading doesn't end the Summary entry's name", { skip: needsNativeAddon }, async () => {
  const colon = plan().replaceAll("`POST /loans/{id}/renew`", "`POST /loans/{id}: renew`");
  assert.deepEqual(await problems(colon), []);
  // An entry that names no heading is cut at its first colon outside a code span, so the name it quotes keeps the colon
  // inside its code span.
  const other = parts.summary.replace("  - `POST /loans/{id}/renew` → `renew_loan`:", "  - `GET /loans/{id}: due` → `due_date`:");
  assert.deepEqual(await problems(plan({ summary: other })), [
    { at: "Summary", problem: "summary-entrypoint", found: atEntry },
    { at: "Summary", problem: "summary-other-entrypoint", found: "`GET /loans/{id}: due` → `due_date`" },
  ]);
});

test("a plan saved with old Mac line endings reads as the same plan", { skip: needsNativeAddon }, async () => {
  for (const text of [plan(), plan({ description: "" })]) {
    assert.deepEqual((await checkPlan(text.replace(/\n/g, "\r"))).shape, (await checkPlan(text)).shape);
  }
});

test("each Summary, Description and diagram problem's message says its own fix", () => {
  const message = (problem: ShapeProblem) => planShapeMessage([problem]);
  assert.match(message({ at: "Summary", problem: "summary-list", found: "" }), /write the Summary as its two bullets: .*; it has none of them/);
  assert.match(message({ at: "Summary", problem: "summary-list", found: "Entrypoints, What it does" }), /it has "Entrypoints, What it does"/);
  assert.match(message({ at: "Summary", problem: "summary-label", found: "Loans renew online.", expected: "unlabelled" }), /take the bullet "Loans renew online\." out of the Summary, which holds only /);
  assert.match(message({ at: "Summary", problem: "summary-other-entrypoint", found: "`renew_loan`" }), /write `renew_loan` in the Summary's "\*\*Entrypoints:\*\*" bullet as an entrypoint's "##" heading writes it after its number, character for character, so the reader finds it below/);
  assert.match(message({ at: atEntry, problem: "entrypoint-description", found: "Renews a loan. It moves.", expected: "sentence" }), /write the entrypoint's Description as one sentence that ends with a period; it reads "Renews a loan\. It moves\."/);
  assert.match(message({ at: titles.unit, problem: "diagram", entrypoints: [atEntry] }), /open the invariant's fold, under the entrypoint `POST \/loans\/\{id\}\/renew` → `renew_loan`, with its diagram: any diagram or picture that shows the invariant best, with its "\*\*Caption:\*\*" line right under it, before "\*\*Formal spec\*\*", "\*\*Formal model\*\*" and "\*\*Tests\*\*"; a test's storyboard doesn't count/);
  assert.match(message({ at: "Summary", problem: "summary-description", found: "Renews a loan.", expected: "The loan page asks to renew a loan.", entrypoints: [atEntry] }), /end the Summary's entry for `POST \/loans\/\{id\}\/renew` → `renew_loan` with its Description, word for word: "The loan page asks to renew a loan\."; the entry reads "Renews a loan\."/);
});

test("planTests reads a long line with no link, a long link target, and a long, deeply indented scenario title, with no recursion that runs out of stack", () => {
  const long = "a".repeat(100000);
  const markdown = plan({
    model: fold(titles.model, sketch("Workers w-1 and w-2 both take renewal r-1, and it is applied once."), `${formalModel}\n\nTest data: ${long}\n\n[data](${long}.ts)`, "**Tests**", [
      "```gherkin",
      "@test @checked @AppliedOnce",
      `${" ".repeat(100000)}Scenario: ${long}`,
      "  Given renewal r-1 is queued",
      "```",
    ].join("\n")),
  });
  const { scenarios, links } = planTests(markdown);
  assert.ok(scenarios.some(scenario => scenario.title === long && scenario.names.includes("AppliedOnce")));
  assert.ok(links.includes(`${long}.ts`));
});
