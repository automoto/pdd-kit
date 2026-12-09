import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { planBlocks } from "../src/plans/contract-names.ts";
import { planShapeMessage, planShapeProblems } from "../src/plans/plan-shape.ts";

// The invariants plan check keeps for the figures and disclosures, tested as properties over generated plans:
//
// I1 Title fidelity: each fold's title and disclosure's summary reads as written, each entity decoded once.
// I2 Conservation: each scenario is counted once, in the evidence line and its statuses, wherever its disclosure is.
// I3 One per disclosure: under **Tests**, each scenario is its own disclosure, holding exactly one scenario.
// I4 The summary is "Scenario: " and the scenario's name.
// I5 Only scenarios' disclosures nest in an invariant's fold.
// I6 Every figure has its `**Caption:**` line right under it.
// I7 A computer use test's storyboard is a fence or an image, with its caption.
// I8 A fold's title and a disclosure's summary hold 200 characters at most.
//
// The layout:
// L1 After the title, the plan's `#` sections are Summary, Entrypoints and Glossary, in order; `##` sections are the
//    older layout, refused once.
// L2 Each entrypoint is `## N. <entrypoint>`, numbered 1, 2, … in order; the Summary names it without its number.
// L3 Under it, `### Formal Spec`, `### Formal Model` and `### Invariants`, in order, as they apply, each holding its
//    own folds.
// L4 Every fold is a closed `<details>`.
// L5 No evidence line: the scenarios' tags carry the evidence.
// L6 The Glossary's subsections are `##` headings.
//
// The Summary, the Descriptions and the diagrams:
// D1 The Summary is two labelled bullets, What it does and Entrypoints, and no other.
// D2 Each entrypoint has one Description right under its heading: one sentence that ends with a period.
// D3 Each Summary entry is its heading's text after the number, a colon, and its Description word for word.
// D4 Every invariant's fold opens with its diagram, any kind of Mermaid diagram or a picture, captioned, before its
//    groups; a test's storyboard, under the tests, isn't it.

/** A small seeded generator, so a failing case is found again from its seed. */
function random(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(items: readonly T[]) => items[Math.floor(next() * items.length)]!;
  return { next, pick, int: (low: number, high: number) => low + Math.floor(next() * (high - low + 1)) };
}

/** Words a title or a scenario's name is made of, with the characters a quoted attribute must hold. */
const words = ["refund", "order", "cart", "line", "stays", "total", "> 0", "&", "\"held\"", "isn't", "after", "5 minutes", "< 10", "paid", "once"];
const kinds = ["unit", "integration", "property", "agent-browser"] as const;
const runStatuses = ["passed", "failed", "planned"] as const;

interface Scenario { name: string; kind: (typeof kinds)[number]; status: (typeof runStatuses)[number] }
/** Diagrams an invariant may open with, any kind that shows it: the check reads where it stands, never its kind. */
const diagrams = [
  "stateDiagram-v2\n    state \"Order placed\" as Placed\n    [*] --> Placed: the shopper pays\n    Placed --> Placed: a second payment, refused",
  "sequenceDiagram\n    participant Shopper\n    participant Orders\n    Shopper->>Orders: place order o-1\n    Orders-->>Shopper: 201, order o-1",
  "flowchart TD\n    q{\"cart empty?\"} -- yes --> r[\"Refused: 400\"]\n    q -- no --> o[\"Order placed\"]",
  "flowchart LR\n    subgraph Before\n        b[\"stock 5\"]\n    end\n    subgraph After\n        a[\"stock 3\"]\n    end\n    Before -- \"order of 2\" --> After",
  "erDiagram\n    ORDER ||--|{ LINE : holds",
  "timeline\n    title Order o-1\n    10:00 : placed\n    10:05 : paid",
] as const;

interface Invariant { title: string; scenarios: Scenario[]; diagram: number; entrypoint: number }
interface Model { entrypoints: { route: string; description: string }[]; invariants: Invariant[] }

const commit = "4b1d2c3e5f60718293a4b5c6d7e8f9012a3b4c5d";

function generate(seed: number): Model {
  const rng = random(seed);
  const sentence = (count: number) => {
    const chosen = Array.from({ length: count }, () => rng.pick(words)).join(" ");
    return chosen.charAt(0).toUpperCase() + chosen.slice(1);
  };
  const routes = [
    { route: "`POST /orders` → [`create_order`]", description: "The cart page places the shopper's order." },
    { route: "`GET /orders` → [`list_orders`]", description: "The orders page lists the shopper's orders, e.g. o-1 and o-2." },
    { route: "`DELETE /orders/{id}` → [`cancel_order`]", description: "The order page cancels an order that isn't paid yet." },
  ];
  const entrypoints = routes.slice(0, rng.int(1, 3));
  const invariants: Invariant[] = Array.from({ length: rng.int(entrypoints.length, entrypoints.length + 2) }, (_, at) => {
    const scenarios: Scenario[] = Array.from({ length: rng.int(1, 3) }, (_, index) => ({
      name: `${sentence(rng.int(2, 5)).toLowerCase()} ${at}.${index}`,
      kind: rng.pick(kinds),
      status: rng.pick(runStatuses),
    }));
    // Each entrypoint has an invariant, the first ones in turn, and the rest go where the draw puts them.
    return { title: `${sentence(rng.int(3, 7))} ${at}`, scenarios, diagram: rng.int(0, diagrams.length - 1), entrypoint: at < entrypoints.length ? at : rng.int(0, entrypoints.length - 1) };
  });
  return { entrypoints, invariants };
}

/** A sentence as a Markdown `<summary>` writes it. */
const html = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

interface Change {
  bare?: [number, number]; merged?: number; summary?: [number, number, string]; evidence?: number; uncaptioned?: number;
  storyboardless?: number; title?: [number, string];
  /** An invariant whose fold opens with no diagram. */
  undrawn?: number;
  /** An entrypoint without its Description, with two sentences in it, or whose Summary entry says it in other words. */
  undescribed?: number; twoSentences?: number; redescribed?: number;
  /** A scenario renamed, its Gherkin and its disclosure's summary alike: the invariant, the scenario, the new name. */
  renamed?: [number, number, string];
  /** A scenario's Markdown disclosure written open, `<details open>`. */
  openDisclosure?: [number, number];
  /** The layout broken: `##` sections, an entrypoint without its number or out of order, no `### Invariants`, a fold left open. */
  olderSections?: boolean; unnumbered?: boolean; misnumbered?: boolean; noInvariantsHeading?: boolean; openFold?: number;
}

function render(model: Model, change: Change = {}): string {
  const fold = (title: string, body: string, open = false) => `<details${open ? " open" : ""}>\n<summary>${html(title)}</summary>\n\n${body}\n\n</details>`;
  const disclose = fold;
  const figure = (caption: boolean) => {
    const diagram = "```mermaid\nflowchart LR\n    open[\"open the page\"] --> act[\"act\"] --> see[\"see the result\"]\n```";
    return `${diagram}${caption ? "\n\n**Caption:** The test's three steps, from opening the page to the result." : ""}`;
  };
  const gherkin = (scenario: Scenario) => [
    "```gherkin", `@${scenario.kind} @${scenario.status}`, `Scenario: ${scenario.name}`, "  Given a shopper with a cart", "  When  the shopper acts", "  Then  the result holds", "```",
  ].join("\n");
  const folds = model.invariants.map((invariant, at) => {
    const title = change.title?.[0] === at ? change.title[1] : invariant.title;
    const statuses = invariant.scenarios.map(({ status }) => status);
    const browser = invariant.scenarios.some(({ kind }) => kind === "agent-browser");
    const tests = invariant.scenarios.flatMap((written, index) => {
      const scenario = change.renamed?.[0] === at && change.renamed[1] === index ? { ...written, name: change.renamed[2] } : written;
      if (change.merged === at && index === 1) return [];
      const body = change.merged === at && index === 0 && invariant.scenarios[1]
        ? `${gherkin(scenario)}\n\n${gherkin(invariant.scenarios[1])}`
        : gherkin(scenario);
      const summary = change.summary?.[0] === at && change.summary[1] === index ? change.summary[2] : `Scenario: ${scenario.name}`;
      // The storyboard sits in the first computer use test's disclosure, the merged one when that test's is merged in.
      const first = invariant.scenarios.findIndex(({ kind }) => kind === "agent-browser");
      const storyboard = browser && index === (change.merged === at && first === 1 ? 0 : first) && change.storyboardless !== at;
      const inside = storyboard ? `${body}\n\n${figure(change.uncaptioned !== at)}` : body;
      const open = change.openDisclosure?.[0] === at && change.openDisclosure[1] === index;
      return [change.bare?.[0] === at && change.bare[1] === index ? inside : disclose(summary, inside, open)];
    });
    // The invariant's diagram, of whatever kind, opens its fold.
    const drawn = `\`\`\`mermaid\n${diagrams[invariant.diagram]}\n\`\`\``;
    const caption = `The rule of invariant ${at}, on order o-1.`;
    const diagram = change.undrawn === at ? [] : [`${drawn}\n\n**Caption:** ${caption}`];
    // An evidence line, as plans wrote one before: its count of tests and what their tags say.
    const evidence = change.evidence === at ? [`${statuses.length} test${statuses.length === 1 ? "" : "s"}: ${statuses.length} ${statuses[0]}`] : [];
    return fold(title, [...evidence, ...diagram, "**Tests**", ...tests].join("\n\n"), change.openFold === at);
  });
  const section = change.olderSections ? "##" : "#";
  const sub = change.olderSections ? "###" : "##";
  const headingOf = ({ route }: { route: string }, at: number) => {
    // The older layout wrote its entrypoints' headings without a number, and no subsections under them.
    const number = change.unnumbered || change.olderSections ? "" : `${change.misnumbered ? model.entrypoints.length - at : at + 1}. `;
    const name = route.match(/\[`([^`]+)`\]/)![1]!;
    return `${sub} ${number}${route}(https://github.com/example/shop/blob/${commit}/src/orders.rs#L${10 * at + 1}-L${10 * at + 9})`.replace(`[\`${name}\`]`, `[\`${name}\`]`);
  };
  const described = (description: string, at: number) =>
    change.twoSentences === at ? `${description} It answers at once.` : description;
  const entrypoints = model.entrypoints.map((entry, at) => [
    headingOf(entry, at), "",
    ...change.undescribed === at || change.olderSections ? [] : [`- **Description:** ${described(entry.description, at)}`, ""],
    ...change.noInvariantsHeading || change.olderSections ? [] : ["### Invariants", ""],
    folds.filter((_, index) => model.invariants[index]!.entrypoint === at).join("\n\n"), "",
  ].join("\n"));
  const glossary = [
    "Shared vocabulary for humans and agents.", "## Checking",
    "**Invariant**:\nA rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.\n_Avoid_: property, guarantee, promise",
    "**Test**:\nOne concrete example of an **invariant**, with real values.\n_Avoid_: SPOT",
    "## Relationships", "- An **invariant** has one or more **tests**.", "## Flagged ambiguities", "- None yet.", "## Trusted Computing Base",
    `**Store** *(assumed)*:\nKeeps each order it is given. → [\`src/store.rs:1-9\`](https://github.com/example/shop/blob/${commit}/src/store.rs#L1-L9)`,
  ].join("\n\n");
  return [
    "# Order Specification", "", "| Author(s) | Tags |", "| --- | --- |", "| ana | `orders`, `cart` |", "", `${section} Summary`, "",
    "- **What it does:** a shopper places an order.",
    "- **Entrypoints:**",
    ...model.entrypoints.map(({ route, description }, at) =>
      `  - ${route.replace(/\[(`[^`]+`)\]/, "$1")}: ${change.redescribed === at ? "The order pages call it." : described(description, at)}`),
    "", `${section} Entrypoints`, "", ...entrypoints, `${section} Glossary`, "", fold("Glossary", glossary), "",
  ].join("\n");
}

const problemsOf = async (markdown: string) => (await planShapeProblems(markdown)).problems.map(({ problem, found }) => `${problem}:${found ?? ""}`);

const seeds = Array.from({ length: 24 }, (_, index) => 1000 + index);

test("I2, I4, I6, I7: a generated plan passes, each scenario in its own disclosure and counted once", async () => {
  for (const seed of seeds) assert.deepEqual(await problemsOf(render(generate(seed))), [], `seed ${seed}`);
});

test("I1: each title and summary reads as written, a > and & and \" in it included, decoded once", () => {
  for (const seed of seeds) {
    const model = generate(seed);
    const titles = planBlocks(render(model)).flatMap(block => block.kind === "fold" ? [block.title] : []);
    // The folds come entrypoint by entrypoint, each invariant's title before its scenarios' summaries.
    const expected = model.entrypoints.flatMap((_, at) => model.invariants.filter(({ entrypoint }) => entrypoint === at)
      .flatMap(({ title, scenarios }) => [title, ...scenarios.map(({ name }) => `Scenario: ${name}`)]));
    assert.deepEqual(titles, [...expected, "Glossary"], `seed ${seed}`);
  }
});

test("I2, I3, I4, I6, I7, I8: each break gives its own problem", async () => {
  let checked = 0;
  for (const seed of seeds) {
    const model = generate(seed);
    const many = model.invariants.findIndex(({ scenarios }) => scenarios.length > 1);
    const browser = model.invariants.findIndex(({ scenarios }) => scenarios.some(({ kind }) => kind === "agent-browser"));
    // A storyboard stands under the tests; the invariant's own diagram above them isn't it.
    const storyboarded = browser;
    const name = model.invariants[0]!.scenarios[0]!.name;
    const cases: [Change, string[]][] = [
      [{ bare: [0, 0] }, [`scenario-fold:outside`]],
      [{ summary: [0, 0, `Scenario: ${name} again`] }, [`scenario-summary:Scenario: ${name} again`]],
      [{ summary: [0, 0, "Tests"] }, [`scenario-summary:Tests`]],
      [{ evidence: 0 }, ["evidence-line"]],
      [{ olderSections: true }, ["older-shape"]],
      [{ unnumbered: true }, model.entrypoints.map(() => "entrypoint-number")],
      ...model.entrypoints.length > 1
        ? [[{ misnumbered: true }, model.entrypoints.flatMap((_, at) => model.entrypoints.length - at === at + 1 ? [] : ["entrypoint-number"])]] as [Change, string[]][]
        : [],
      [{ noInvariantsHeading: true }, model.entrypoints.map(() => "subsection")],
      [{ openFold: 0 }, ["fold"]],
      [{ title: [0, `${"A".repeat(200)}`] }, []],
      [{ title: [0, `${"A".repeat(201)}`] }, ["invariant-title:201"]],
      // A disclosure's summary, "Scenario: " and the name, holds 200 characters at most.
      [{ renamed: [0, 0, "a".repeat(190)] }, []],
      [{ renamed: [0, 0, "a".repeat(191)] }, ["scenario-summary:201"]],
      ...many >= 0 ? [[{ merged: many }, ["scenario-fold:2"]]] as [Change, string[]][] : [],
      ...browser >= 0 ? [[{ uncaptioned: browser }, ["caption"]]] as [Change, string[]][] : [],
      ...storyboarded >= 0 ? [[{ storyboardless: storyboarded }, ["storyboard"]]] as [Change, string[]][] : [],
      // Every invariant opens with its diagram, whatever its kind, and every entrypoint with its one-sentence
      // Description, which its Summary entry repeats word for word.
      [{ undrawn: 0 }, ["diagram"]],
      [{ undescribed: 0 }, ["entrypoint-description"]],
      [{ twoSentences: 0 }, ["entrypoint-description"]],
      [{ redescribed: 0 }, ["summary-description"]],
    ];
    for (const [change, expected] of cases) {
      // An expected problem without a colon is compared by its kind alone.
      const found = (await problemsOf(render(model, change))).map(problem => expected.every(want => want.includes(":")) ? problem : problem.split(":")[0]!);
      assert.deepEqual(found, expected, `seed ${seed}, ${JSON.stringify(change)}`);
      checked++;
    }
  }
  assert.ok(checked > 100, `${checked} cases`);
});

test("I6: a storyboard without its caption is uncaptioned, and its **Caption:** line right after it captions it", async () => {
  const model = generate(1001);
  const at = model.invariants.findIndex(({ scenarios }) => scenarios.some(({ kind }) => kind === "agent-browser"));
  assert.ok(at >= 0, "the seed has a computer use test");
  const bare = render(model, { uncaptioned: at });
  assert.deepEqual((await problemsOf(bare)).map(problem => problem.split(":")[0]), ["caption"]);
  const storyboardEnd = /(see the result"\]\n```)/;
  assert.match(bare, storyboardEnd);
  const after = bare.replace(storyboardEnd, "$1\n\n**Caption:** The test's three steps, from opening the page to the result.");
  assert.deepEqual(await problemsOf(after), []);
});

test("I3: a scenario's disclosure written open is refused, since each stays closed until a reader opens it", async () => {
  const model = generate(1000);
  assert.deepEqual(await problemsOf(render(model, { openDisclosure: [0, 0] })), ["scenario-fold:open"]);
  const { problems } = await planShapeProblems(render(model, { openDisclosure: [0, 0] }));
  assert.match(planShapeMessage(problems), /write the disclosure "Scenario: [^"]+" closed, `<details>` without `open`/);
});

test("I5: a fold other than a scenario's disclosure, inside an invariant's fold, is still refused", async () => {
  const model = generate(7);
  const plan = render(model).replace("**Tests**", "<details>\n<summary>More</summary>\n\nA note.\n\n</details>\n\n**Tests**");
  assert.ok((await problemsOf(plan)).includes("nested-fold:More"));
});


