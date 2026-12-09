import "./support/setup.ts";
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { lemmaScriptAnnotations } from "../src/backends/lemmascript/annotations.ts";
import { lemmascriptToolSource } from "../src/backends/lemmascript/sources.ts";
import { formsOf as palFormsOf, palForms } from "../src/backends/pulse-c/pal-forms.ts";
import { palSource } from "../src/backends/pulse-c/sources.ts";
import { palcsAnnotations } from "../src/backends/pulse-csharp/annotations.ts";
import { palcsSource } from "../src/backends/pulse-csharp/sources.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { pinnedSourceFiles } from "../src/backends/source.ts";
import { verusToolSource } from "../src/backends/verus/sources.ts";
import { calledNames, unexplainedContractNames, unexplainedNamesMessage, verusClauseKinds, type UnexplainedName } from "../src/plans/contract-names.ts";
import { glossaryFoldTitle, groupLabel } from "../src/plans/fold-shape.ts";
import { withToolSource } from "./support/tool-source.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

/** The names a plan leaves unexplained, when every language's tool was read. */
async function misses(markdown: string): Promise<UnexplainedName[]> {
  const { misses: found, unread } = await unexplainedContractNames(markdown);
  assert.deepEqual(unread, [], "every language's tool was read");
  return found;
}

// A reader met `renew_post(…)` in an entrypoint's contract with nothing saying what it means: its definition sat
// further down the fold and the Glossary had no entry. create-plan-artifact's rule is that every name a shown contract
// calls has its meaning in the Glossary; this check is its backstop.

const contract = [
  "```rust",
  "pub fn renew_loan(loan: &mut Loan, today: Day) -> (r: Result<(), RenewError>)",
  "    ensures",
  "        // A renewal moves the due date 14 days later",
  "        renew_post(*old(loan), *loan, today, r),",
  "```",
].join("\n");

const definition = [
  "```rust",
  "pub open spec fn renew_post(before: Loan, after: Loan, today: Day, r: Result<(), RenewError>) -> bool {",
  "    &&& renewable(before, today) ==> after.due == before.due + 14",
  "}",
  "```",
].join("\n");

const specLabel = `**${groupLabel("spec")}**`;
const at = (path: string) => `https://github.com/example/loans/blob/4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d/${path}`;

/** An invariant's formal spec: the entrypoint's contract, then the spec function it calls. */
const card = (opening = contract) => [
  specLabel,
  "",
  `[\`src/loans.rs:12-16\`](${at("src/loans.rs")}#L12-L16)`,
  "",
  opening,
  "",
  `[\`spec/loans.rs:3-6\`](${at("spec/loans.rs")}#L3-L6)`,
  "",
  definition,
].join("\n");

const glossaryOf = (entries: string) => [
  "<details>", `<summary>${glossaryFoldTitle}</summary>`, "", "Shared vocabulary for humans and agents.", "", "## Loans", "", entries, "",
  "## Relationships", "", "## Flagged ambiguities", "", "## Trusted Computing Base", "", "</details>",
].join("\n");

/** The entrypoint's own fold: the link to its lines and its whole contract, every promise annotated. */
const entrypointFold = ["### Formal Spec", "", "<details>", "<summary>Formal spec</summary>", "", `[\`src/loans.rs:12-16\`](${at("src/loans.rs")}#L12-L16)`, "", contract, "", "</details>"].join("\n");

const plan = (statement: string, glossary: string, outside = "", top = "") => [
  "# Loan Renewal Specification",
  "",
  "# Summary",
  "",
  "- **What it does:** a member renews a loan.",
  "- **Entrypoints:**",
  "  - `POST /loans/{id}/renew` → `renew_loan`: The loan page asks to renew a loan.",
  "",
  "# Entrypoints",
  "",
  "## 1. `POST /loans/{id}/renew` → `renew_loan`",
  "",
  "- **Description:** The loan page asks to renew a loan.",
  "",
  top,
  "",
  outside,
  "",
  "### Invariants",
  "",
  "<details>",
  "<summary>A renewal moves the due date 14 days later</summary>",
  "",
  "```mermaid\nflowchart LR\n    due[\"due on day 10\"] -- \"renewed on day 3\" --> later[\"due on day 24\"]\n```",
  "",
  "**Caption:** A loan due on day 10 and renewed on day 3 is due on day 24.",
  "",
  statement,
  "",
  "**Tests**",
  "",
  "<details>",
  "<summary>Scenario: a loan due on day 10 renewed on day 3 is due on day 24</summary>",
  "",
  "```gherkin",
  "@test @proved @spot_renew_on_day_3",
  "Scenario: a loan due on day 10 renewed on day 3 is due on day 24",
  "  Given a loan due on day 10",
  "  When  renew_loan runs on day 3",
  "  Then  the loan is due on day 24",
  "```",
  "",
  "</details>",
  "",
  "</details>",
  "",
  "# Glossary",
  "",
  glossary,
].join("\n");

const unexplained = plan(card(), glossaryOf("**Test**:\nAn example the checker proves from the spec alone."));
const explained = plan(card(), glossaryOf("**`renew_post`**:\nA loan due on day 10 and renewed on day 3 is due on day 24."), "", entrypointFold);

test("a formal spec's entrypoint contract calling a spec function the Glossary lacks fails, naming the invariant; with its entry it passes", { skip: needsNativeAddon }, async () => {
  const section = "A renewal moves the due date 14 days later";
  assert.deepEqual(await misses(unexplained), [{ section, name: "renew_post" }]);
  assert.deepEqual(await misses(explained), []);
  const message = unexplainedNamesMessage(await unexplainedContractNames(unexplained));
  assert.match(message, /`renew_post`, first called in "A renewal moves the due date 14 days later": add a Glossary entry for it/);
  // The Glossary is read inside its fold, and a term in it never counts elsewhere in the plan.
  const unfolded = plan(card(), "**`renew_post`**:\nA loan due on day 10 and renewed on day 3 is due on day 24.");
  assert.deepEqual(await misses(unfolded), []);
  const elsewhere = plan(card(), glossaryOf("**Test**:\nAn example.")).replace("# Summary\n", "# Summary\n\n**`renew_post`**: due 14 days later.\n");
  assert.deepEqual(await misses(elsewhere), [{ section, name: "renew_post" }]);
});

test("a contract shown outside the folds, as a plan in an earlier shape shows one, is checked as a formal spec's entrypoint contract is", { skip: needsNativeAddon }, async () => {
  const outside = [contract.replace("renew_loan", "store_loan"), "", definition].join("\n");
  const folded = `${specLabel}\n\nNot written yet.`;
  const section = "`POST /loans/{id}/renew` → `renew_loan`";
  assert.deepEqual(await misses(plan(folded, glossaryOf("**Test**:\nAn example."), outside)), [{ section, name: "renew_post" }]);
});

test("a contract on a function the heading doesn't name, or code with no contract clause, is never checked; the entrypoint's is, in any fold", { skip: needsNativeAddon }, async () => {
  const lemma = card(["```rust", "pub fn settle(a: &mut Account)", "    ensures", "        a.closed(),", "```"].join("\n"))
    .replace(definition, `${definition}\n\n${contract.replace("renew_loan", "audit_loan")}`);
  assert.deepEqual(await misses(plan(lemma, "")), []);
  // The entrypoint's own contract is checked wherever its formal spec shows it.
  const further = card(["```rust", "pub fn settle(a: &mut Account)", "    ensures", "        a.closed(),", "```"].join("\n"))
    .replace(definition, `${definition}\n\n${contract}`);
  assert.deepEqual((await misses(plan(further, ""))).map(({ name }) => name), ["renew_post"]);
  // A fold with no group labels is read as what its code is, as an older plan's fold: one that shows the entrypoint's
  // contract is a formal spec.
  const details = `<details>\n<summary>Another fold</summary>\n\n${contract}\n\n${definition}\n\n</details>`;
  assert.deepEqual((await misses(plan(details, ""))).map(({ name }) => name), ["renew_post"]);
  const body = "```rust\npub fn renew_loan(loan: &mut Loan) {\n    loan.due = renew_post(loan.due, 14);\n}\n```";
  assert.deepEqual(await misses(plan(card(body), "")), []);
});

const block = (language: string, text: string, shown = true) => ({ language, text, shown });

/** The spec functions each block's contracts call, sorted, when every language's tool was read. */
async function called(blocks: Parameters<typeof calledNames>[0]): Promise<string[][]> {
  const { called: names, unread } = await calledNames(blocks);
  assert.deepEqual(unread, [], "every language's tool was read");
  return names.map(found => [...found].sort());
}

// What a contract may call that the language, the verifier or a library defines never counts, whatever it is
// named: only the spec functions the plan itself defines, in a block shown or folded, do, each reached in its shape.
test("in Verus, a call counts only when it reaches a spec function the plan defines, method or free as it is", { skip: needsNativeAddon }, async () => {
  const contract = block("rust", [
    "pub fn settle(a: &mut Account, n: u64) -> (r: Result<u64, E>)",
    "    requires",
    "        old(a).balance() >= 0, old(a).wf(), seq![1, 2].len() == 2, Seq::<(u8, u8)>::empty().len() == 0,",
    "    ensures",
    "        r == Ok(final(a).balance), forall|i: int| 0 <= i < n ==> ledger::posted::<u64>(a, i),",
    "        settled(old(a), a, n, r), a.history.cloned() == old(a).history, // not_a_call(x)",
    "        spec_affirm(r is Ok), r != Err(E::Message(\"refused(a)\")), wf(a), a.posted(0),",
    "{",
    "    helper(a)",
    "}",
  ].join("\n"));
  const definitions = block("rust", [
    "spec fn settled(before: Account, after: Account, n: u64, r: Result<u64, E>) -> bool { true }",
    "pub open spec fn posted<T>(a: Account, i: int) -> bool { true }",
    "spec fn refused(a: Account) -> bool { false }",
    "proof fn lemma_settled(a: Account) ensures settled(a, a, 0, Ok(0)) {}",
    "fn helper(a: &mut Account) {}",
    "impl Account {",
    "    pub closed spec fn wf(&self) -> bool { self.balance >= 0 }",
    "}",
  ].join("\n"), false);
  assert.deepEqual(await called([contract, definitions]), [["posted", "settled", "wf"], []]);
});

// Verus's clauses are the grammar's own nodes, a loop's included, and a mode is `spec` with whatever follows it.
test("in Verus, every clause node counts, a loop's and a `returns` included, across an elided line; the body never does", { skip: needsNativeAddon }, async () => {
  const contract = block("rust", [
    "pub fn drain<'a>(q: &'a mut Queue<'a>, n: u64) -> (r: u64)",
    "    requires",
    "        q.ready(),",
    "    ...",
    "    returns",
    "        checked_total(n),",
    "{",
    "    let mut i = 0;",
    "    while i < n",
    "        invariant_except_break q.kept(i),",
    "        decreases measure(n, i),",
    "    {",
    "        i = step(i);",
    "    }",
    "    i",
    "}",
  ].join("\n"));
  const definitions = block("rust", [
    "pub open spec(checked) fn checked_total(n: u64) -> u64 { n }",
    "spec fn measure(n: u64, i: u64) -> int { n - i }",
    "spec fn step(i: u64) -> u64 { i + 1 }",
    "impl<'a> Queue<'a> {",
    "    pub open spec fn ready(&'a self) -> bool { true }",
    "    pub closed spec fn kept(&'a self, i: u64) -> bool { true }",
    "}",
  ].join("\n"), false);
  assert.deepEqual(await called([contract, definitions]), [["checked_total", "kept", "measure", "ready"], []]);
});

test("in Verus, characters outside ASCII before or inside a contract change nothing it is read as", { skip: needsNativeAddon }, async () => {
  const contract = block("rust", [
    "/// Renews a loan — due ≤ 14 days later → or refused. ✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓",
    "pub fn renew(l: &mut Loan) -> (r: bool)",
    "    requires",
    "        renewable(*old(l), \"≤ 14\"),",
    "    ensures",
    "        renewed(*old(l), *l, r), // → 14 days",
    "{",
    "    shift(l) // body: never a contract — ≤",
    "}",
  ].join("\n"));
  const definitions = block("rust", [
    "// ≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤≤",
    "spec fn renewable(l: Loan, why: &str) -> bool { true }",
    "spec fn renewed(a: Loan, b: Loan, r: bool) -> bool { r }",
    "spec fn shift(l: &mut Loan) -> bool { true }",
  ].join("\n"), false);
  assert.deepEqual(await called([contract, definitions]), [["renewable", "renewed"], []]);
});

// The layouts a contract is written in: every one reads its calls, with no parse error to make a clause end early.
test("in Verus, a clause reads its calls in every layout it is written in", { skip: needsNativeAddon }, async () => {
  const definitions = block("rust", ["a", "c", "d", "g", "h", "k"].map(name => `spec fn ${name}(x: int) -> bool { true }`).join("\n"), false);
  const layouts: [string, string, string[]][] = [
    ["a keyword, conditions deeper", "pub fn f(x: int) -> (r: int)\n    requires\n        a(x),\n        c(x),\n    ensures\n        d(r),\n{\n    x\n}", ["a", "c", "d"]],
    ["the first condition on the keyword's line, the next deeper", "pub fn f(x: int) -> (r: int)\n    requires a(x),\n        c(x),\n    ensures d(r),", ["a", "c", "d"]],
    ["conditions at the keyword's own indentation", "pub fn f(x: int) -> (r: int)\n    requires\n    a(x),\n    c(x),\n    ensures\n    d(r),", ["a", "c", "d"]],
    ["conditions at the same level after `requires a(x),`", "pub fn f(x: int) -> (r: int)\n    requires a(x),\n    c(x),\n    ensures d(r),", ["a", "c", "d"]],
    ["keywords at column 0, conditions deeper", "pub fn f(x: int) -> (r: int)\nrequires\n    a(x),\nensures\n    d(r),", ["a", "d"]],
    ["everything at column 0", "pub fn f(x: int) -> (r: int)\nrequires\na(x),\nensures\nd(r),", ["a", "d"]],
    ["a clause on the fn line, the next clause below", "pub fn f(x: int) -> (r: int) requires a(x), c(x)\n    ensures d(r),", ["a", "c", "d"]],
    ["a clause on the fn line wrapped at column 0", "pub fn f(x: int) -> (r: int) requires a(x) &&\nc(x), ensures d(r),", ["a", "c", "d"]],
    ["a call whose `)` returns to the keyword's level", "pub fn f(x: int) -> (r: int)\n    ensures\n        g(\n            x,\n    ) && h(r),\n", ["g", "h"]],
    ["a forall body dedented to the keyword", "pub fn f(n: int) -> (r: int)\n    ensures\n        forall|i: int| 0 <= i < n ==>\n    k(i),\n", ["k"]],
    ["tabs under spaces", "pub fn f(x: int) -> (r: int)\n    requires\n\t\ta(x),\n    ensures\n\t\td(r),", ["a", "d"]],
    ["tabs everywhere", "pub fn f(x: int) -> (r: int)\n\trequires\n\t\ta(x),\n\tensures\n\t\td(r),", ["a", "d"]],
    ["`&&&` bullets", "pub fn f(x: int) -> (r: int)\n    ensures\n        &&& a(r)\n        &&& c(r),", ["a", "c"]],
    ["match arms", "pub fn f(x: int) -> (r: Result<int, int>)\n    ensures\n        match r {\n            Ok(v) => a(v),\n            Err(e) => c(e),\n        },", ["a", "c"]],
    ["a loop's invariant in a body", "pub fn f(n: int) {\n    let mut i = 0;\n    while i < n\n        invariant\n            a(i),\n            c(i),\n        decreases n - i,\n    {\n        i = i + 1;\n    }\n}", ["a", "c"]],
    ["a loop's invariant on the while's line", "pub fn f(n: int) {\n    while i < n invariant a(i), c(i) {\n        i = i + 1;\n    }\n}", ["a", "c"]],
    ["a method in an impl", "impl S {\n    pub fn f(&self) -> (r: int)\n        requires\n            a(1),\n        ensures\n            d(r),\n    {\n        0\n    }\n}", ["a", "d"]],
    ["a blank line between conditions", "pub fn f(x: int) -> (r: int)\n    requires\n        a(x),\n\n        c(x),\n    ensures\n        d(r),", ["a", "c", "d"]],
    ["a comment line between conditions", "pub fn f(x: int) -> (r: int)\n    requires\n        a(x),\n    // the second condition\n        c(x),\n    ensures\n        d(r),", ["a", "c", "d"]],
    ["an elided condition", "pub fn f(x: int) -> (r: int)\n    requires\n        a(x),\n        ...\n        c(x),\n    ensures\n        d(r),", ["a", "c", "d"]],
  ];
  for (const [layout, text, expected] of layouts) {
    assert.deepEqual((await called([block("rust", text), definitions]))[0], expected, layout);
  }
});

// A plan's code is a fragment: a contract line cut short leaves a call open, and the grammar then runs the clause on
// into the items after it. The Admin Dashboard plan's `watch_page` did, and the body of the spec function after it
// read as its clause.
test("in Verus, a clause cut short never takes the items after it for its own", { skip: needsNativeAddon }, async () => {
  // The smallest cut of that plan's text with which the grammar's recovery runs the clause on into the next item.
  const cut = block("rust", [
    "pub fn watch_page<F: Fn(Turn) -> (AuthRead, Seen, Option<ApplyOutcome>) + 'static, G: Fn(Turn) -> ApplyOutcome + Send + Sync + 'static>(",
    ") -> (t: Watching)",
    "    requires",
    "            seen_rt(r.1) == *rt && seen_fresh(r.1) && (seen_screen(r.1) matches Some(s) ==> (match auth_event_spec(s, r.0)",
    "pub open spec fn handlers_ok<P, E, O, S, D, C>(rt: DashboardRuntime, policy: P, on_event: E, on_open_edit: O, on_submit: S, on_delete: D, on_status: C) -> bool",
    "    &&& forall|s: AdminScreen, p: PagePolicy| #[trigger] policy.ensures((s,), p) ==> p == page_policy_spec(s)",
    ") -> (v: AnyView)",
  ].join("\n"));
  const definitions = block("rust", [
    "spec fn seen_rt(s: Seen) -> DashboardRuntime;",
    "spec fn page_policy_spec(s: AdminScreen) -> PagePolicy;",
  ].join("\n"), false);
  assert.deepEqual(await called([cut, definitions]), [["seen_rt"], []]);
});

// An entrypoint named `len`, `push` or `new` is an exec function, which no contract can call: the library's
// `self@.len()`, `old(self)@.push(x)` and `Seq::new(…)` stay the library's.
test("an exec function the plan shows never makes a library's function of the same name count", { skip: needsNativeAddon }, async () => {
  const vector = block("rust", [
    "impl Stack {",
    "    pub fn len(&self) -> (n: usize)",
    "        ensures n == self@.len(),",
    "    { self.items.len() }",
    "    pub fn push(&mut self, x: u8)",
    "        ensures self@ == old(self)@.push(x), self.wf(),",
    "    { self.items.push(x) }",
    "    pub fn new(n: usize) -> (r: Self)",
    "        ensures r@ == Seq::new(n as nat, |i: int| 0u8),",
    "    { Stack { items: Vec::new() } }",
    "    pub open spec fn wf(&self) -> bool { self.items.len() < 100 }",
    "}",
  ].join("\n"));
  assert.deepEqual(await called([vector]), [["wf"]]);
});

// LemmaScript's annotation comments are read from its pinned source, never listed here.
test("in LemmaScript, a free call counts when the plan defines that function, type arguments or not; a method call never does", { skip: needsNativeAddon }, async t => {
  if (!await withToolSource(t, lemmascriptToolSource)) return;
  const { prefix, keywords } = await lemmaScriptAnnotations(AbortSignal.timeout(60_000));
  assert.ok(keywords.size > 0, "lsc's source yields no annotation keyword: the check would read no LemmaScript contract");
  assert.equal(prefix, "//@ ", "the fixture writes its annotations //@");
  for (const used of ["requires", "ensures"]) assert.ok(keywords.has(used), `the fixture uses //@ ${used}`);
  // `//@ contract` is prose and `//@ type` a type: lsc's IR holds no expression for either.
  for (const prose of ["contract", "type"]) assert.ok(!keywords.has(prose), `//@ ${prose} is never read as code`);
  const contract = block("typescript", [
    "// Totals a cart — prices ≤ 10⁶ → cents",
    "//@ contract totals the cart, like total_of (the old one) did",
    "//@ requires valid_cart<Cart>(c) && perm(c.items, sorted) && c.label !== \"café ≤\"",
    "//@ ensures total_of(c) >= 0 && c.items.every(ok)",
    "export function total(c: Cart): number {",
  ].join("\n"));
  const definitions = block("typescript", [
    "export function valid_cart(c: Cart): boolean { return true; }",
    "function total_of(c: Cart): number { return 0; }",
    "function every(xs: number[]): boolean { return true; }",
  ].join("\n"), false);
  const tla = block("tla", "SortedOut == \\A xs \\in Lists : Sorted(Sort(xs))");
  assert.deepEqual(await called([contract, definitions, tla]), [["total_of", "valid_cart"], [], []]);
});

// pal-csharp's spec attribute, the attributes that take a string and their namespace are read from its pinned source,
// never listed here.
test("in pulse-csharp, a call counts when it reaches a method carrying pal-csharp's spec attribute, read from its source", { skip: needsNativeAddon }, async t => {
  if (!await withToolSource(t, palcsSource)) return;
  const { spec, attributes, namespace } = await palcsAnnotations(AbortSignal.timeout(60_000));
  assert.ok(attributes.size > 0, "pal-csharp's source yields no attribute that takes a string: the check would read no C# contract");
  for (const used of ["Requires", "Ensures", "Throws", "Preserves", "Decreases", "PreservesValue"]) assert.ok(attributes.has(used), `the fixture uses [${used}]`);
  assert.deepEqual([spec, namespace], ["Spec", "PalLang"], "the fixture marks its spec functions [Spec] and [PalLang.Spec]");
  const contract = block("csharp", [
    "// Sorts — every n ≤ 10⁶ → in place",
    "[Requires(\"Old(n) == n && Contents(xs).Count > 0 && Implies(n > 0, IsSorted(xs)) && Same(xs, ys) && Label(xs) != \\\"café\\\"\")]",
    "[PalLang.EnsuresAttribute(@\"IsPermutation(xs, Result) && Result.Length == xs.Length && Count(xs) > 0\")]",
    "[Throws(typeof(ArgumentException), \"!InRange(n)\"), Preserves(\"Wf() && this.Balanced() && Specs.Ordered(xs)\")]",
    "[Decreases(\"Size(xs)\"), PreservesValue(\"Total(xs)\")]",
    "int[] Sort(int[] xs, int n)",
  ].join("\n"));
  const definitions = block("csharp", [
    "static class Specs {",
    "    [Spec] public static bool IsSorted(int[] xs) => true;",
    "    [Spec] static bool IsPermutation(int[] a, int[] b) { return true; }",
    "    [PalLang.Spec] static bool InRange(int n) => n >= 0;",
    "    [Spec] public static bool Ordered(int[] xs) => true;",
    "    [Spec] public static int Size(int[] xs) => xs.Length;",
    "    [Spec] public static int Total(int[] xs) => 0;",
    "    [Spec] public static string Label(int[] xs) => \"é\";",
    "    public static int Count(int[] xs) => xs.Length;",
    "}",
    "class Ledger {",
    "    [Spec] bool Wf() => true;",
    "    [Spec, Pure] public bool Balanced() => true;",
    "}",
  ].join("\n"), false);
  const found = await called([contract, definitions]);
  assert.deepEqual(found, [["Balanced", "InRange", "IsPermutation", "IsSorted", "Label", "Ordered", "Size", "Total", "Wf"], []]);
});

// PAL writes a C function's contract as clause macros, and marks a function a contract may call pure: both are read
// from the pinned PAL's own pal.h and front end rather than a list of pdd-kit's, so the check follows PAL when its pin
// moves.
test("in PAL's C, a clause macro's calls count, a clause spanning lines included, when they reach a function PAL's pure marker declares", { skip: needsNativeAddon }, async t => {
  if (!await withToolSource(t, palSource)) return;
  const forms = await palForms(AbortSignal.timeout(60_000));
  assert.ok(forms.clauses.size > 0, "PAL's pal.h yields no clause macro: the check would read no C contract");
  assert.ok(forms.pure.size > 0, "PAL's source yields no pure marker: no C function would count as one a contract calls");
  for (const used of ["_requires", "_ensures", "_preserves"]) assert.ok(forms.clauses.has(used), `the fixture uses ${used}`);
  assert.ok(forms.pure.has("_pure"), "the fixture marks its spec functions _pure");
  const pay = [
    "int pay(int *p, int x)",
    "  _requires(_live(p) && in_range(x) && helper(x))",
    "  _ensures(return == scaled(x,",
    "                            rate(*p)) && _old(*p) == *p)",
    "  _preserves(wallet_ok(p));",
  ].join("\n");
  const specs = [
    "_pure bool in_range(int x) { return 0 < x && x <= 100; }",
    "_pure int scaled(int x, int r);",
    "static _pure _total int rate(int v) { return v; }",
    "_pure bool wallet_ok(int *p);",
    "int helper(int x) { return x; }",
  ].join("\n");
  const found = await called([block("c", pay), block("c", specs, false)]);
  assert.deepEqual(found, [["in_range", "rate", "scaled", "wallet_ok"], []]);
});

// The native search counts a file's UTF-8 bytes; a JavaScript string counts UTF-16 units. Text before a declaration
// with characters outside ASCII (≤, —, →) must neither hide a pure function nor make a plain one pure.
test("in PAL's C, characters outside ASCII and comments before a declaration change nothing it is read as", { skip: needsNativeAddon }, async t => {
  if (!await withToolSource(t, palSource)) return;
  const contract = block("c", "int f(int x)\n  _requires(in_range(x) && helper(x));");
  for (const count of [1, 8, 12, 40]) {
    const wide = "≤".repeat(count);
    // In a string, where no comment is blanked: the text before each declaration keeps its width.
    const pureAfter = block("c", `const char *why = "x ${wide} 100 — so in_range holds → ✓";\n_pure bool in_range(int x) { return 0 < x; }\nint helper(int x);`, false);
    assert.deepEqual(await called([contract, pureAfter]), [["in_range"], []], `${count} wide characters before a pure function`);
    const plainAfter = block("c", `_pure bool in_range(int x);\nconst char *why = "${wide}";\nint helper(int x) { return x; }`, false);
    assert.deepEqual(await called([contract, plainAfter]), [["in_range"], []], `${count} wide characters before a plain function`);
  }
  const commented = block("c", "/* not _pure: it logs */ int helper(int x);\n// we used to write _requires(in_range(x)) here\nint g(int x);", false);
  const quiet = block("c", "// we used to write _requires(in_range(x)) here\nint g(int x);");
  assert.deepEqual(await called([quiet, commented, block("c", "_pure bool in_range(int x);", false)]), [[], [], []],
    "a clause macro in a comment is no clause");
  assert.deepEqual(await called([contract, commented, block("c", "_pure bool in_range(int x);", false)]), [["in_range"], [], []],
    "a pure marker in a comment marks nothing");
});

// What the check reads of a tool is its source at the pinned commit, never an edit made in pdd-kit's checkout of it.
test("an edit in the checkout of a tool's source never changes what is read of it", { skip: needsNativeAddon }, async t => {
  const shared = await withToolSource(t, palSource);
  if (shared === undefined) return;
  const tools = await mkdtemp(join(tmpdir(), "pdd-kit-edited-tool-sources-"));
  t.after(() => rm(tools, { recursive: true, force: true }));
  const checkout = join(`${palSource.name}-source`, palSource.commit!);
  await cp(join(shared, checkout), join(tools, checkout), { recursive: true, verbatimSymlinks: true });
  process.env.PDD_KIT_TOOLS_HOME = tools;
  const header = join(tools, checkout, "examples", "pal.h");
  await writeFile(header, `${await readFile(header, "utf8")}\n#define _bogus(p) __attribute__((annotate("pal-bogus", __capture_args(p))))\n`);
  assert.ok(!(await palForms(AbortSignal.timeout(60_000))).clauses.has("_bogus"), "the edited, linked-to pal.h was never read");
});

test("a PAL clause macro expands to an annotation capturing its argument, or to another clause macro; a pure marker to the annotation PAL's front end marks pure", { skip: needsNativeAddon }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "pal-source-"));
  await mkdir(join(dir, "test"));
  await mkdir(join(dir, "cpp"));
  await writeFile(join(dir, "test", "pal.h"), [
    "#define __capture_args(...) __COUNTER__",
    "#define _requires(p) __attribute__((annotate(\"pal-requires\", __capture_args(p))))",
    "#define _shape __attribute__((annotate(\"pal-shape\")))",
    "#define _clean __attribute__((annotate(\"pal-clean\")))",
    "#define _label(name) __attribute__((annotate(\"pal-label\", #name)))",
    "#define _check(p) ({ __attribute__((annotate(\"pal-check\", __capture_args(p)))) {} })",
    "#define _quoted(args) _quoted(__capture_args(args))",
    "#define _both(p) _requires(p) _requires(!(p))",
    "",
  ].join("\n"));
  await writeFile(join(dir, "cpp", "impl.cpp"), [
    "void read(Builder &builder, Attr *attr) {",
    "  if (auto ann = dyn_cast<AnnotateAttr>(attr); ann && ann->getAnnotation() == \"pal-clean\") {",
    "    builder.set_pure();",
    "  }",
    "}",
    "",
  ].join("\n"));
  const forms = await palFormsOf(join(dir, "test", "pal.h"), join(dir, "cpp", "impl.cpp"));
  assert.deepEqual([[...forms.clauses].sort(), [...forms.pure]], [["_both", "_requires"], ["_clean"]]);
});

// A tool's source is read only for a language a plan shows code in; one that can't be read leaves that language
// unchecked and named, never the whole plan failed, and every other language is still checked. The test runs offline
// with a tools folder of its own, so no source is there to read.
test("contracts whose tool's source can't be read are named as unread, and every other language is still checked", { skip: needsNativeAddon }, async () => {
  const csharp = (shown: boolean) => block("csharp", "[Requires(\"IsSorted(xs)\")]\nint[] Sort(int[] xs)", shown);
  const shownCsharp = await calledNames([block("rust", "pub fn f(x: u8)\n    requires\n        ok(x),"), block("rust", "spec fn ok(x: u8) -> bool { true }", false), csharp(true)]);
  assert.deepEqual(shownCsharp.called, [["ok"], [], []]);
  assert.deepEqual(shownCsharp.unread.map(({ contracts }) => contracts), ["pulse-csharp's C#"]);
  const foldedCsharp = await calledNames([block("rust", "pub fn f(x: u8)\n    requires\n        ok(x),"), csharp(false)]);
  assert.deepEqual(foldedCsharp.unread, [], "a language shown only in folds isn't read, so nothing is missing");
  const plan = [
    "# Plan", "", "## 2. Formal Verification", "", "### 2.1 Entrypoint: `sort`", "", "Sorting.", "",
    "```csharp", "[Requires(\"IsSorted(xs)\")]", "int[] Sort(int[] xs)", "```", "", "## 4. Glossary", "",
  ].join("\n");
  const check = await unexplainedContractNames(plan);
  assert.deepEqual(check.misses, []);
  assert.match(unexplainedNamesMessage(check), /couldn't check these contracts.*\n- pulse-csharp's C#: /s);
});

// The grammar pdd-kit carries names Verus's clauses; the pinned Verus's own parser says which clauses there are.
test("every clause keyword of the pinned Verus's parser has its clause node kind in the check, but the known gap", async t => {
  if (!await withToolSource(t, verusToolSource)) return;
  const { folder, files: [parser] } = await pinnedSourceFiles(verusToolSource, ["dependencies/syn/src/verus.rs"], AbortSignal.timeout(60_000));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const text = await readFile(parser!, "utf8");
  const keywords = [...text.matchAll(/pub struct \w+ \{([^}]*)\}/g)].flatMap(([, body]) => {
    const keyword = /Token!\[(\w+)\]/.exec(body!)?.[1];
    return keyword && /\bexprs: Specification\b/.test(body!) ? [keyword] : [];
  });
  assert.ok(keywords.length > 0, "the pinned Verus's parser shows no clause keyword");
  // A known limit: the grammar has no node for a trait method's default_ensures (contract-names.ts says so).
  const knownGap = ["default_ensures"];
  const missing = keywords.filter(keyword => !verusClauseKinds.includes(`${keyword}_clause`) && !knownGap.includes(keyword));
  assert.deepEqual(missing, [], `clause keywords with no clause kind in the check: ${missing.join(", ")}`);
  for (const gap of knownGap) assert.ok(keywords.includes(gap), `${gap} is a known gap only while the pinned Verus has it`);
});

// macOS's temporary folder is behind a link (/var is /private/var), and Windows can name it in 8.3 form: plan check
// writes the plan's code to files there, and must find what the native search reports of them by their real paths.
test("pdd-kit tool plan check reads a plan alike when the temporary folder is behind a link", { skip: needsNativeAddon }, async t => {
  const scratch = await mkdtemp(join(tmpdir(), "plan-check-linked-"));
  await mkdir(join(scratch, "real"));
  await symlink(join(scratch, "real"), join(scratch, "linked"), process.platform === "win32" ? "junction" : "dir");
  const saved = { TMPDIR: process.env.TMPDIR, TEMP: process.env.TEMP, TMP: process.env.TMP };
  process.env.TMPDIR = process.env.TEMP = process.env.TMP = join(scratch, "linked");
  t.after(async () => {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(scratch, { recursive: true, force: true });
  });
  // The plan and its repository live there too, as they do in a project under a linked folder.
  const dir = await mkdtemp(join(tmpdir(), "plan-check-"));
  await writeFile(join(dir, "bad.md"), unexplained);
  await mkdir(join(dir, "tests"));
  await writeFile(join(dir, "tests", "loans.rs"), "verus! {\nproof fn spot_renew_on_day_3() {}\n}\n");
  const out: string[] = [];
  const io = { out: (text: string) => out.push(text), err: (text: string) => out.push(text) };
  assert.equal(await runTool("plan", "check", ["--repo", dir, join(dir, "bad.md")], io), 1, out.join(""));
  assert.match(out.join(""), /`renew_post`, first called in "A renewal moves/);
  assert.doesNotMatch(out.join(""), /couldn't check/);
});

test("pdd-kit tool plan check exits 1 naming each unexplained name or a plan it couldn't read, and 0 for a plan that passes", { skip: needsNativeAddon }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "plan-check-"));
  await writeFile(join(dir, "bad.md"), unexplained);
  await writeFile(join(dir, "good.md"), explained);
  // The plan's repository holds the test its scenario names.
  await mkdir(join(dir, "tests"));
  await writeFile(join(dir, "tests", "loans.rs"), "verus! {\nproof fn spot_renew_on_day_3() {}\n}\n");
  const out: string[] = [];
  const io = { out: (text: string) => out.push(text), err: (text: string) => out.push(text) };
  assert.equal(await runTool("plan", "check", ["--repo", dir, join(dir, "bad.md")], io), 1);
  assert.match(out.join(""), /`renew_post`, first called in "A renewal moves/);
  out.length = 0;
  assert.equal(await runTool("plan", "check", ["--repo", dir, join(dir, "good.md")], io), 0);
  assert.match(out.join(""), /good\.md: it has create-plan-artifact's shape: .* a folded Glossary with an entry for every spec function/);
  assert.equal(await runTool("plan", "lint", [join(dir, "good.md")], io), 2);
  out.length = 0;
  assert.equal(await runTool("plan", "check", [join(dir, "missing.md")], io), 1);
  assert.match(out.join(""), /couldn't check .*missing\.md/);
});
