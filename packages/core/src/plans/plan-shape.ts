/**
 * Whether a plan has create-plan-artifact's shape: its three sections, no prose outside its Summary but each
 * entrypoint's one-sentence Description, and no code but the formal spec or model, in its folds.
 *
 * - After the title, `# Summary`, the plan's prose besides each entrypoint's Description, is two bullets in order: `**What it does:**`, and
 *   `**Entrypoints:**` with one entry a bullet under it per entrypoint heading: the heading's text after its number,
 *   a colon, and the entrypoint's Description word for word. What the proofs assume is the Glossary's Trusted
 *   Computing Base, and how each invariant is checked is its fold's. After the bullets the Summary takes what a user
 *   adds: diagrams, pictures, the text that goes with them, and `Still open:` lines. Before it come the title and the
 *   header table.
 * - `# Entrypoints` holds a numbered `## 1. …` heading per entrypoint, counting from 1 in order, as its caller sees it
 *   and linked to its code. Right under it comes its one `- **Description:** <one sentence>` bullet: what it does for
 *   its caller, ending with a period. Then come, as they apply and in this order, `### Formal Spec` with the entrypoint's
 *   own fold "Formal spec" (its whole contract, every promise annotated with its invariant's sentence), `### Formal
 *   Model` with its fold "Formal model", and `### Invariants` with its invariants, one fold each: a closed `<details>`
 *   whose `<summary>` is the invariant as one plain sentence of at most 200 characters. The fold holds no count of its
 *   tests, and, in order:
 *   - its diagram, first: any diagram or picture that shows the invariant best, with its `**Caption:**` line right
 *     under it; a test's storyboard, inside its disclosure, isn't it. Only a draft that reads "Not written yet" has
 *     none yet;
 *   - `**Formal spec**` (or "specs") for a check in place: a link to the entrypoint's lines and its signature and whole
 *     contract, then the helper contracts, spec functions and lemmas it uses, each a link and its code;
 *   - `**Formal model**` (or "models") for a TLA+ model: a link and the model;
 *   - `**Tests**`, last, then its tests, each scenario a disclosure of its own, a closed `<details>` whose `<summary>`
 *     is "Scenario: " and its name, holding its Gherkin, whose tags carry the evidence: `@test @proved` or `@test
 *     @planned` against a formal spec, `@test @checked` or `@test @planned` against a formal model, `@test @refuted`
 *     for a claim the checker refused, and any other test empirical, such as `@unit @planned`. A `@test` scenario
 *     also carries its test's own name as a tag, which `plan-tests.ts` looks up. A computer use test's storyboard (a
 *     Mermaid flow until it runs, then its screenshots or screen recording) follows its scenario.
 *   The formal groups stand as they apply: an invariant checked only by tests has its diagram and its tests. Each comment above a
 *   promising clause of a shown contract is one of the plan's invariants word for word, and each invariant's sentence
 *   is a comment in its formal spec or model, as `promise-comments.ts` reads them.
 * - What a member adds stays wherever they put it: a captioned figure, or a paragraph that opens with `**Note:**`,
 *   which the plan never writes itself.
 * - `# Glossary` is one fold titled "Glossary": the owner's opening line, `##` clusters of `**Term**:` entries, then
 *   `## Relationships`, `## Flagged ambiguities` and `## Trusted Computing Base`, whose pieces each link the
 *   trusted contract.
 * - A plan in the older layout, `##` sections with a `###` heading per entrypoint, is read a level down and refused
 *   once, with how to convert it.
 *
 * A link to code names the commit its lines come from, as a GitHub permalink does: a repository-relative link opens at
 * the repository's default branch, or at whatever ref the reader is on, whose lines move on.
 *
 * An entrypoint's names are the code names its heading shows in backticks. The code is read by ast_grep in its own
 * grammar, as `contract-names.ts` reads it: the functions a formal spec's code blocks declare, whether its first one
 * states a contract, and Verus's `external_body`. A TLA+ block's declarations are read line by line. A test
 * in a formal spec is a function named as a test (`spot_…`) or a block that carries the `pdd_spot` marker.
 *
 * Known limits:
 * - a model is checked for its label, its description and an opening shown whole, but not for which function it opens
 *   with, since a model names its own functions;
 * - a function is matched to an entrypoint by its name alone, never by its path or its type;
 * - a Verus entrypoint is trusted when it is `external_body` or `external` with a `// TRUSTED:` reason, as the verus
 *   skill writes a trusted piece. One without a reason is a stub still to be proved, as every entrypoint is while its
 *   plan is written. Other backends' trusted markers aren't read;
 * - a link pins a commit when its path holds a commit's hex name after `blob/`, `src/`, `tree/` or `raw/`; a branch
 *   whose name is hex passes for one.
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { nodesOfKinds } from "../tools/ast-grep.ts";
import {
  annotated, annotationsFor, cardKind, grammars, headingNames, modelDeclarations, modelLanguages, planBlocks, readAnnotations,
  type AnnotationReads, type Annotations, type Block, type Code, type Grammar, type Unread,
} from "./contract-names.ts";
import {
  computerUseTags, empiricalTags, entrypointsTitle, glossaryClosing, glossaryFoldTitle, glossaryOpening,
  glossaryTitle, groupLabel, groupOf, invariantTitleLimit, olderShape, refutedTest, sectionReference,
  descriptionLabel, olderSummaryLabels, statusTags, summaryLabels, summaryLists, summaryTitle, testMarkers, testName, testTag,
} from "./fold-shape.ts";
import { azureGitLink, commitPart, linkPinsCommit } from "./commit-link-rules.ts";
import { closest, commentsOf, holds, isNote, keepingOnly, sentence, sentencesOf } from "./promise-comments.ts";
import { linkTargetsOf, readScenarios, testNamesOf } from "./scenario-rules.ts";
import { foldKind, homeOf, numberIs, numberedTitle, outOfOrder, subsectionOrder } from "./subsection-rules.ts";

export { glossaryFoldTitle };

export function planStatus(markdown: string): "draft" | "ready to prove" | undefined {
  const status = /^Status:[ \t]*(draft|ready to prove)\.?[ \t]*(?:[\r\n]|$)/i.exec(markdown.trimStart())?.[1]?.toLowerCase();
  if (status === "draft" || status === "ready to prove") return status;
}

/**
 * What a plan breaks of create-plan-artifact's shape:
 * - `missing`: a section the plan lacks: Summary, Entrypoints or Glossary;
 * - `older-shape`: the shape plans had before, an invariant's `#### Invariant:` heading with its "See tests" and "See
 *   the formal spec" or "See the formal model" folds, which one fold per invariant replaces;
 * - `summary-prose`: a paragraph or a diagram in the Summary before its bullets;
 * - `summary-list`: a Summary whose two labelled bullets, "What it does" and "Entrypoints", are missing or out of
 *   order, or whose entrypoints have no bullet;
 * - `summary-label`: a Summary bullet other than those two, such as an older plan's "What it promises";
 * - `summary-entrypoint`: an entrypoint heading the Summary's Entrypoints bullet doesn't name as the heading does;
 * - `summary-other-entrypoint`: a name in the Summary's Entrypoints bullet that is no entrypoint heading;
 * - `summary-description`: an entry of the Summary's Entrypoints bullet whose sentence isn't its entrypoint's
 *   Description, word for word;
 * - `entrypoint-description`: an entrypoint without its one `- **Description:**` bullet right under its heading, with
 *   a second one, or with one that isn't a single sentence ending with a period;
 * - `diagram`: an invariant's fold that doesn't open with its diagram, a captioned picture, before its labelled groups;
 * - `caption`: a Mermaid diagram, a wireframe or an image, without its `**Caption:**` line right after it;
 * - `section`: a heading, a fold or a test out of the plan's shape, such as a numbered `## 2. Formal Verification`;
 * - `invariant-title`: an invariant's fold without its sentence as its title, with Markdown in it, or with more than
 *   200 characters, which the shape refuses;
 * - `fold`: an invariant's or an entrypoint's fold written open (`<details open>`);
 * - `nested-fold`: a fold inside an invariant's fold, which the shape refuses;
 * - `evidence-line`: a count of an invariant's tests in its fold, such as "3 tests: 3 proved · formal spec in Verus",
 *   which its scenarios' tags carry instead;
 * - `group`: an invariant's groups out of their form: tests outside "**Tests**", a label twice or out of order, or
 *   "**Formal spec**" and "**Formal model**" without their plural for several entrypoints or models;
 * - `entrypoint-fold`: an entrypoint whose invariants are checked formally without its own fold, "Formal spec" or
 *   "Formal model", under its `### Formal Spec` or `### Formal Model` (in the older layout, right under its heading);
 * - `annotation-missing`: an invariant whose sentence no comment reads as, word for word, in its fold's formal spec or
 *   model, or in its entrypoint's own fold, so the reader can't find the clause that states it;
 * - `annotation-unknown`: a promise comment in an entrypoint's own fold that reads as none of the plan's invariants and
 *   isn't a `Note:`, so the formal spec says the promise in new words; a contract several headings show carries the
 *   invariants of each;
 * - `annotation-other`: a promise comment in an invariant's fold other than its own sentence, which its fold leaves out;
 * - `annotation-view`: an invariant's fold whose code isn't its entrypoint's fold's code with every other invariant's
 *   comment taken out;
 * - `annotation-ambiguous`: a block of an invariant's fold that declares a name several blocks of its entrypoint's fold
 *   declare, such as `Sorted` in a spec and in its model, when its link doesn't name the file and lines of exactly one
 *   of them, so the check can't tell which code it shows;
 * - `description`: a paragraph in a formal spec or model other than a link to the lines whose code follows;
 * - `opening`: a formal spec or model that doesn't open with a link to its lines followed by its code;
 * - `elided`: an entrypoint's contract cut with `...`;
 * - `other-function`: a formal spec that opens with a function other than the entrypoint its heading names;
 * - `no-contract`: an entrypoint a formal spec shows with no contract and no `// proposed` mark;
 * - `external-body`: an entrypoint that Verus trusts (`external_body` with a `// TRUSTED:` reason) shown in the formal
 *   spec of an invariant with a `@test` scenario, which would read as proved; an invariant only tests that run the code
 *   check shows such a contract as the one the proofs assume;
 * - `prose`: a description outside the Summary and the entrypoints' Descriptions: a paragraph, a list or a table outside
 *   the blocks the plan holds;
 * - `code`: code that isn't formal spec or model, outside the formal groups, such as the implementation or a command;
 * - `evidence`: an invariant with no test, so nothing says how it is checked;
 * - `status`: a test without a tag naming its status;
 * - `formal`: tests tagged `@test` without the formal spec or model they are checked against, a `@proved` or `@checked`
 *   test whose group is the other kind, or, read in the plan's repository, an invariant with no formal group whose
 *   sentence a promise comment of a contract or a model there reads as, which its tests check;
 * - `test-in-spec`: a test in a formal spec or model, which belongs in a Gherkin scenario under "**Tests**";
 * - `test-name`: a `@test` scenario without its test's name as one tag beside `@test` and its status;
 * - `test-unknown`: a `@proved`, `@checked` or `@refuted` scenario naming a test no file of the repository declares;
 * - `test-missing`: a test of the unit's tests files that no scenario names;
 * - `entrypoint-number`: an entrypoint's heading without its number, or out of order: `## 1. …`, `## 2. …`;
 * - `subsection`: an entrypoint's fold outside its `### Formal Spec` or `### Formal Model`, an invariant's outside
 *   `### Invariants`, or those subsections out of their order;
 * - `scenario-fold`: a scenario under "**Tests**" outside a disclosure of its own, a disclosure that holds no
 *   scenario or several, or one written open (`<details open>`);
 * - `scenario-summary`: a scenario's disclosure whose summary isn't "Scenario: " and the scenario's name, or holds more
 *   than 200 characters, which the shape refuses;
 * - `storyboard`: a computer use test without its storyboard;
 * - `link-ref`: a link to code, in an entrypoint's heading, a formal group or a trusted piece, that names no commit;
 * - `glossary`: the Glossary outside its single fold;
 * - `title`: the Glossary's fold titled otherwise, or written open;
 * - `glossary-opening`: the Glossary's first paragraph isn't the owner's opening line;
 * - `glossary-preamble`: a paragraph between the opening line and the first `##` subsection;
 * - `glossary-code`: a code block in the Glossary;
 * - `glossary-section`: Relationships, Flagged ambiguities or Trusted Computing Base missing or out of order;
 * - `glossary-entry`: a paragraph of a subsection that isn't in that subsection's form.
 */
export const shapeProblemKinds = [
  "missing", "operation", "glossary-link", "older-shape", "caption", "summary-prose", "summary-list", "summary-label", "summary-entrypoint",
  "summary-other-entrypoint", "summary-description", "entrypoint-description", "diagram",
  "section", "entrypoint-number", "subsection", "invariant-title", "fold", "nested-fold", "scenario-fold", "scenario-summary", "evidence-line", "group",
  "entrypoint-fold", "annotation-missing", "annotation-unknown", "annotation-other", "annotation-view", "annotation-ambiguous",
  "description", "opening", "elided", "other-function", "no-contract", "external-body", "prose", "code", "evidence",
  "status", "formal", "test-in-spec", "test-name", "test-unknown", "test-missing", "storyboard", "link-ref",
  "glossary", "title", "glossary-opening", "glossary-preamble", "glossary-code", "glossary-section", "glossary-entry",
] as const;

export type ShapeProblemKind = typeof shapeProblemKinds[number];

export interface ShapeProblem {
  /** The invariant or heading it is under, such as "Only the newest request changes the grid". */
  at: string;
  problem: ShapeProblemKind;
  /** What the plan shows instead: a heading, a title, the paragraph, the code, or the function a formal spec declares. */
  found?: string;
  /** The entrypoint's names, for a formal spec that opens with another function. */
  entrypoints?: string[];
  /** The label or line expected there, the subsection a Glossary paragraph is in, or where a test no scenario names is. */
  expected?: string;
}

/** A heading as the reader sees it, without its links' targets. */
const plainTitle = (title: string) => title.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").trim();

const link = String.raw`\[[^\]\n]+\]\([^)\s]+\)`;
/** A paragraph of links and nothing else, such as [`home.rs:8-40`](https://github.com/o/r/blob/<commit>/home.rs#L8-L40). */
const linksOnly = new RegExp(String.raw`^(?:${link}[\s,·]*)+$`);
/** A paragraph of images and nothing else: screenshots, or pictures `plan_image` drew. */
const imagesOnly = /^(?:(?:!\[[^\]]*\]\([^)\s]+\)|<img\b[^>]*>)\s*)+$/;
/** A line that stands for code left out: `...` or `…`, alone or in a comment. */
const elision = /^\s*(?:\/\/|\/\*|--|#)?\s*(?:\.\.\.|…)\s*(?:\*\/)?\s*,?\s*$/;
/** A comment that marks code not written yet, as `// proposed`. */
const proposed = /(?:\/\/|\/\*|--|#)\s*proposed\b/i;
/** Verus's attributes that keep a function's body from being proved: `external_body` and `external`. */
const verusExternal = /\bverifier\s*(?:::\s*|\(\s*)external(?:_body)?\b/;
/** The reason a trusted piece carries, which the verus skill writes and its trust account reads. */
const trustedReason = /\/\/\s*TRUSTED\b/;
/** A model's own file, as opposed to a model checker's configuration beside it. */
const modelFile = /\.tla$/i;
/** The fences that are pictures, never code: diagrams and interface sketches. */
const pictures = new Set(["mermaid", "wireframe"]);

/** Whether a block is a picture: a Mermaid diagram or a wireframe, or an image alone in its paragraph. */
const isPicture = (block: Block) =>
  (block.kind === "code" && pictures.has(block.language))
  || (block.kind === "text" && paragraphs(block.text).some(paragraph => imagesOnly.test(paragraph)));

/** An entrypoint's Description: `- **Description:** <one sentence>`, its colon inside the bold or after it. */
const descriptionBullet = new RegExp(String.raw`^[-*+]\s+\*\*${descriptionLabel}(?::\*\*|\*\*:)\s*(.*)$`);

/**
 * A stretch of text as its paragraphs, each list item a paragraph of its own: a bullet and the lines that go on from
 * it, joined.
 */
const listItems = (text: string) => text.split(/\n\s*\n/).flatMap(stretch => {
  const items: string[][] = [];
  for (const line of stretch.split("\n")) {
    if (/^\s*[-*+]\s/.test(line) || !items.length) items.push([line.trim()]);
    else items.at(-1)!.push(line.trim());
  }
  return items.map(item => item.join(" ").trim()).filter(Boolean);
});

/** Abbreviations whose period ends no sentence, as the text before that period ends. */
const abbreviation = /(?:^|[\s("“])(?:[Ee]\.g|[Ii]\.e|etc|vs|cf|approx|incl|a\.m|p\.m|U\.S|U\.K|Mr|Mrs|Ms|Dr|St)$/;

/**
 * Whether a Description is one sentence that ends with a period: it has words, and no period, question mark or
 * exclamation mark followed by a space ends a sentence inside it, other than an abbreviation's. A code span's text is
 * never read as a sentence's end.
 */
const oneSentence = (text: string) => {
  const plain = text.replace(/`[^`]*`/g, "code");
  if (!/\.["”’')\]]*$/.test(plain) || !/[\p{L}\p{N}]/u.test(plain)) return false;
  for (const end of plain.matchAll(/([.!?]+)["”’')\]]*(?=\s)/g)) {
    const before = plain.slice(0, end.index);
    if (end[1] !== "." || !abbreviation.test(before)) return false;
  }
  return true;
};
/** Markdown in a title, which a fold's title shows as typed: code spans, emphasis, links, tags. */
const titleMarkdown = /`|\*\*|__|\]\(|<\/?[A-Za-z]/;

/**
 * Whether a link to code names the commit its lines come from. A repository-relative path names none: a code host opens
 * it at the repository's default branch, or at whatever ref the reader is on. A link into a code host's files
 * names one when its ref, after `blob/`, `src/`, `tree/` or `raw/`, is a commit's hex name, as a permalink's is. A link
 * to a page elsewhere (another document, a paper) or to a heading of the plan is no link to code. A link that starts
 * with two slashes is to another host with no scheme, not a root path, so it names none. The URL standard reads the
 * link's host, path and `version`; commit-link-rules.ts decides.
 */
function pinsCommit(target: string): boolean {
  const parsed = URL.canParse(target) ? new URL(target) : undefined;
  const version = parsed?.searchParams.get("version") ?? null;
  return linkPinsCommit(target, parsed !== undefined, parsed?.hostname ?? "", parsed?.pathname ?? "", version !== null, version ?? "");
}

/** The targets of a stretch of Markdown's links. */
const linkTargets = (text: string) => [...text.matchAll(/\]\(([^)\s]+)\)/g)].map(([, target]) => target!);

/** The paragraphs of a stretch of prose, as the reader sees them, each on one line. */
const paragraphs = (text: string) =>
  text.split(/\n\s*\n/).map(paragraph => paragraph.split("\n").map(line => line.trim()).join(" ").trim())
    .filter(paragraph => paragraph);

/**
 * Where a link to code points, its commit left out and the rest kept: the host and repository, the file and its lines.
 * Only a known host's shape says where its commit is. GitHub's `/<owner>/<repo>/blob|tree|raw/<ref>/` and Bitbucket's
 * `/<owner>/<repo>/src/<ref>/`, read by their host first, then on any other host a GitLab path's ref after
 * `/-/blob|tree|raw/`, and an Azure DevOps link's `version` (`GC<commit>`) are left out. Any other link is kept whole, its commit too, and a relative link loses only a leading
 * `./`.
 */
function codePlace(target: string): string {
  if (!URL.canParse(target)) return target.replace(/^\.\//, "");
  const url = new URL(target);
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/");
  const ref = commitPart(host, parts);
  if (ref >= 0) parts[ref] = "@";
  url.pathname = parts.join("/");
  if (azureGitLink(host, url.pathname)) url.searchParams.delete("version");
  url.searchParams.sort();
  return url.href;
}

/** A link to code as a message names it: the file's path and its lines, such as `src/Sorted.model/Sorted.tla#L3-L5`. */
function shownPlace(target: string): string {
  const [path = "", range = ""] = target.split("#", 2);
  const azure = URL.canParse(target) ? new URL(target).searchParams.get("path")?.replace(/^\//, "") : undefined;
  const file = azure ?? /\/(?:-\/)?(?:blob|src|tree|raw)\/[^/]+\/(.+)$/i.exec(path)?.[1] ?? path.replace(/^\.\//, "");
  return range ? `${file}#${range}` : file;
}

/** The targets of the links right before each code block of `contents`: the links-only paragraph that ends the prose just before it. */
function linkedPlaces(contents: readonly Block[]): Map<Block, string[]> {
  const places = new Map<Block, string[]>();
  for (const [index, block] of contents.entries()) {
    if (block.kind !== "code") continue;
    const before = contents[index - 1];
    const last = before?.kind === "text" ? paragraphs(before.text).at(-1) : undefined;
    places.set(block, last !== undefined && linksOnly.test(last) ? linkTargets(last) : []);
  }
  return places;
}

/** A caption: a paragraph that opens with its bold label, `**Caption:**` (or `**Caption**:`), then what it says. */
const caption = /^\*\*Caption(?::\*\*|\*\*:)\s*\S/;

/**
 * The plan's blocks with each figure's caption taken in as part of its figure, and the figures without one. A figure is
 * a Mermaid diagram, a wireframe or an image anywhere outside the Glossary, in an invariant's fold included. Its caption
 * is the `**Caption:**` paragraph right after it, which leaves the blocks.
 */
function captioned(blocks: readonly Block[]): { blocks: Block[]; uncaptioned: { at: string; what: string }[] } {
  const kept: Block[] = [];
  const uncaptioned: { at: string; what: string }[] = [];
  let at = "";
  let pending: { at: string; what: string } | undefined;
  /** The titles of the folds a block is in, innermost last, with where the reader was before each. */
  const folds: { title: string | undefined; at: string }[] = [];
  const shown = () => !folds.some(({ title }) => title === glossaryFoldTitle);
  const settle = () => {
    if (pending) uncaptioned.push(pending);
    pending = undefined;
  };
  for (const block of blocks) {
    if (block.kind === "text" && shown()) {
      const stretches: string[] = [];
      for (const stretch of block.text.split(/\n\s*\n/)) {
        const flat = stretch.split("\n").map(line => line.trim()).join(" ").trim();
        if (!flat) continue;
        if (pending && caption.test(flat)) {
          pending = undefined;
          continue;
        }
        settle();
        // An image with its caption on the very next line: the caption's lines are part of the figure.
        const lines = stretch.split("\n");
        const labelled = lines.findIndex(line => caption.test(line.trim()));
        const image = (labelled > 0 ? lines.slice(0, labelled) : lines).map(line => line.trim()).join(" ").trim();
        if (labelled > 0 && imagesOnly.test(image)) {
          stretches.push(lines.slice(0, labelled).join("\n"));
          continue;
        }
        stretches.push(stretch);
        if (imagesOnly.test(flat)) pending = { at, what: `the image "${quoted(flat)}"` };
      }
      if (stretches.length) kept.push({ ...block, text: stretches.join("\n\n") });
      continue;
    }
    settle();
    if (block.kind === "fold") {
      folds.push({ title: block.title, at });
      // A scenario's disclosure is part of its invariant's fold, which a figure in it is reported under.
      if (block.title && !scenarioDisclosure(block)) at = block.title;
    } else if (block.kind === "foldEnd") at = folds.pop()?.at ?? at;
    if (block.kind === "heading") at = placeOf(block, at);
    else if (block.kind === "code" && shown() && pictures.has(block.language)) {
      pending = { at, what: `the ${block.language === "mermaid" ? "diagram" : "sketch"} that starts "${quoted(block.text.split("\n").find(line => line.trim() && line.trim() !== "---" && !/^title:/.test(line.trim()))?.trim() ?? "mermaid")}"` };
    }
    kept.push(block);
  }
  settle();
  return { blocks: kept, uncaptioned };
}

/**
 * Where a message names a block under a heading: the heading as the reader sees it, an entrypoint's without its number,
 * and under an entrypoint's `### Formal Spec`, `### Formal Model` or `### Invariants`, the entrypoint still.
 */
function placeOf(heading: Extract<Block, { kind: "heading" }>, at: string): string {
  const title = plainTitle(heading.title);
  if (heading.level === 3 && subsectionOrder(title) >= 0) return at;
  return heading.level === 2 ? numberedTitle(title).name : title;
}

/** A paragraph shortened to show in a message. */
const quoted = (paragraph: string) => paragraph.length > 80 ? `${paragraph.slice(0, 77)}...` : paragraph;

/**
 * A member's note: a paragraph that opens with its bold label, `**Note:**`, which the plan never writes itself, so the
 * label marks a member's words wherever they put them.
 */
const memberNote = /^\*\*Note(?::\*\*|\*\*:)\s*\S/;

/** A count of an invariant's tests, `3 tests: 2 proved, 1 planned · formal spec in Verus`, as folds once opened with. */
const countLine = /^\d+ tests?(?::|\s+·|$)/;

/** The lines an invariant's fold holds besides its blocks: links, pictures, an open question, a draft's line, a note. */
const allowedInInvariant = (paragraph: string) =>
  linksOnly.test(paragraph) || imagesOnly.test(paragraph) || paragraph === "---"
  || /^Not written yet\b/.test(paragraph) || /^Still open: /.test(paragraph) || memberNote.test(paragraph);

/** A Gherkin scenario: its name, the tags it carries, its own and its Feature's, and the tags written above it. */
interface Scenario {
  title: string;
  tags: string[];
  own: string[];
}

/** The scenarios of a Gherkin block, each with the tags written above it and above its Feature, as scenario-rules.ts reads them. */
function scenariosOf(text: string): Scenario[] {
  const { titles, tags, own } = readScenarios(text);
  return titles.map((title, index) => ({ title, tags: tags[index]!, own: own[index]! }));
}

/**
 * The names a `@test` scenario gives its test: its own tags beside its evidence (`test`, a status, an empirical test's
 * kind or a computer use test's tool), exactly one when it is written right.
 */
const testNames = (scenario: Scenario) => testNamesOf(scenario.own);

type CodeBlock = Extract<Block, { kind: "code" }>;
type FoldBlock = Extract<Block, { kind: "fold" }>;

/** A formal group of an invariant's fold: its kind, its label as written, and its blocks. */
interface Group {
  kind: "spec" | "model";
  label: string;
  contents: Block[];
}

interface Invariant {
  /** The fold's title, the invariant as one sentence. */
  title: string;
  fold: FoldBlock;
  /** The entrypoint it is under: its heading, the names it shows, and its own folds. */
  entrypoint: Entrypoint;
  /** Its blocks outside its formal groups, in order: a diagram of it, then its tests. */
  blocks: Block[];
  /** Whether a `**Tests**` label opens its tests, and whether some Gherkin stands outside it. */
  tested: boolean;
  testsOutside: boolean;
  groups: Group[];
  /** The group labels as they come, `Tests` included, to check their order. */
  labels: string[];
  /** The titles of the folds inside it other than its scenarios' disclosures. */
  nested: string[];
  /** Each disclosure under its tests: its summary and the Gherkin it holds. */
  disclosures: { title: string; gherkin: CodeBlock[]; open: boolean }[];
  /** The scenarios under its tests that stand outside a disclosure, by name. */
  bare: string[];
  /** Whether its diagram, a captioned picture, opens the fold before its labelled groups. */
  pictured: boolean;
  /** Whether a storyboard, a picture or a link to a recording, stands under its tests. */
  storyboarded: boolean;
}

/**
 * An entrypoint's own fold, under its `### Formal Spec` or `### Formal Model`: "Formal spec" with the entrypoint's
 * whole contract, every promise annotated with the sentence of the invariant it states, or "Formal model" with its model.
 */
interface EntrypointFold {
  kind: "spec" | "model";
  fold: FoldBlock;
  contents: Block[];
  /** Whether an invariant's fold stood before it under the heading. */
  late: boolean;
}

interface Entrypoint {
  title: string;
  names: Set<string>;
  folds: EntrypointFold[];
  /** Whether a fold of it stood outside the `###` subsection it belongs in, reported once. */
  misplaced?: boolean;
  /** Each `- **Description:**` bullet under it, and whether it stood right under the heading, before the subsections. */
  descriptions: { text: string; placed: boolean }[];
}

/** The `###` subsections under an entrypoint's heading, in order, as they apply: `subsectionOrder` reads each title's place. */
export const entrypointSubsections = ["Formal Spec", "Formal Model", "Invariants"] as const;

/** Whether a fold is a scenario's disclosure: a `<details>` whose summary names a scenario. */
const scenarioDisclosure = (fold: FoldBlock) => /^Scenario:/.test(fold.title ?? "");

interface Outline {
  decisions: boolean;
  /** The `##` sections, in order. */
  sections: string[];
  invariants: Invariant[];
  /** Each paragraph that may not stand where it is, with the heading it is under. */
  prose: { at: string; paragraph: string }[];
  /** Each code block outside the formal groups that isn't Gherkin or a picture, with the heading it is under. */
  code: { at: string; block: CodeBlock }[];
  /** Each heading, fold or test out of the plan's shape. */
  misplaced: { at: string; found: string }[];
  /** What the older shape left: its invariant headings and folds, the first one found and how many there are. */
  older: string[];
  /** Each link to code that names no commit: in an entrypoint's heading and in the Glossary's trusted pieces. */
  unpinned: { at: string; target: string }[];
  /** The Glossary's folds, and what stands outside them. */
  glossary: { folds: { fold: FoldBlock; contents: Block[] }[]; outside: string[] };
  /** The Summary's prose, each stretch as written, and its diagrams, in order. */
  summary: ({ kind: "text"; text: string } | { kind: "picture"; text: string })[];
  /** Each entrypoint's heading as the reader sees it, without its links' targets. */
  entrypoints: string[];
  /** Each entrypoint, with its own folds. */
  entrypointInfo: Entrypoint[];
  /** Each entrypoint heading without its number in order, or out of order, and each `###` out of its place. */
  layout: { at: string; problem: "entrypoint-number" | "subsection"; found: string; expected: string }[];
}

/** An invariant's fold read into its tests, their disclosures and its formal groups. */
function invariantOf(fold: FoldBlock, contents: readonly Block[], entrypoint: Entrypoint): Invariant {
  const invariant: Invariant = {
    title: fold.title ?? "", fold, entrypoint, blocks: [], tested: false, testsOutside: false, groups: [], labels: [],
    nested: [], disclosures: [], bare: [], pictured: false, storyboarded: false,
  };
  // Each paragraph on its own, so a label opens its group wherever it stands in a stretch of prose.
  const items: Block[] = contents.flatMap((block): Block[] => block.kind === "text"
    ? block.text.split(/\n\s*\n/).filter(stretch => stretch.trim()).map(text => ({ ...block, text }))
    : [block]);
  let group: Group | "tests" | undefined;
  let depth = 0;
  /** The scenario's disclosure the blocks are in, under the tests. */
  let disclosure: Invariant["disclosures"][number] | undefined;
  for (const block of items) {
    if (block.kind === "fold") {
      if (depth++ === 0) {
        if (group === "tests") invariant.disclosures.push(disclosure = { title: block.title ?? "", gherkin: [], open: block.open === true });
        else invariant.nested.push(block.title ?? "");
      }
      continue;
    }
    if (block.kind === "foldEnd") {
      if (--depth === 0) disclosure = undefined;
      continue;
    }
    // The invariant's diagram opens the fold, before its labelled groups; a test's storyboard, in its disclosure, isn't it.
    if (group === undefined && depth === 0 && isPicture(block)) invariant.pictured = true;
    if (group === "tests" && (isPicture(block) || (block.kind === "text" && paragraphs(block.text).some(paragraph => linksOnly.test(paragraph))))) {
      invariant.storyboarded = true;
    }
    const flat = block.kind === "text" ? paragraphs(block.text)[0] ?? "" : "";
    const opened = block.kind === "text" ? groupOf(flat) : undefined;
    if (opened) {
      invariant.labels.push(opened.label);
      if (opened.kind === "tests") {
        invariant.tested = true;
        group = "tests";
      } else {
        group = { kind: opened.kind, label: opened.label, contents: [] };
        invariant.groups.push(group);
      }
      continue;
    }
    const gherkin = block.kind === "code" && block.language === "gherkin";
    // Tests are the invariant's wherever they stand; outside "**Tests**" they are also out of place, and under it each
    // scenario sits in its own disclosure.
    if (gherkin && group !== "tests") invariant.testsOutside = true;
    if (gherkin && disclosure) disclosure.gherkin.push(block);
    else if (gherkin && group === "tests" && depth === 0) {
      const names = scenariosOf(block.text).map(({ title }) => title);
      invariant.bare.push(...names.length ? names : [""]);
    }
    if (typeof group === "object" && !gherkin) group.contents.push(block);
    else invariant.blocks.push(block);
  }
  // A group is what its code is, whatever its label says; the label is checked against that.
  for (const group of invariant.groups) {
    group.kind = cardKind(group.contents.flatMap(block => block.kind === "code" ? [block.language] : []), group.label.toLowerCase());
  }
  return invariant;
}

/** The plan read as create-plan-artifact's shape. */
function outlineOf(blocks: readonly Block[]): Outline {
  const outline: Outline = {
    decisions: false, sections: [], invariants: [], prose: [], code: [], misplaced: [], older: [], unpinned: [],
    glossary: { folds: [], outside: [] }, summary: [], entrypoints: [], entrypointInfo: [], layout: [],
  };
  const sectionTitles = [summaryTitle, entrypointsTitle, glossaryTitle];
  // The sections' level: `#` in the plan's layout, `##` in the older one, which is read the same way a level down.
  const base = blocks.find((block): block is Extract<Block, { kind: "heading" }> =>
    block.kind === "heading" && block.level <= 2 && sectionTitles.includes(plainTitle(block.title)))?.level ?? 1;
  if (base === 2) outline.older.push(`the sections as "## " headings`);
  let section = "";
  let at = "";
  let titled = false;
  let entrypoint: Entrypoint | undefined;
  /** Where the `###` subsection under the entrypoint comes in their order (-1 before the first), and the ones it has had. */
  let subsection = -1;
  let subsections: number[] = [];
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index]!;
    if (block.kind === "heading") {
      const title = plainTitle(block.title);
      at = placeOf(block, at);
      // The title is the heading before the first section; a heading at the sections' level after one is a section.
      if (block.level < base || (block.level === base && !titled && section === "" && !sectionTitles.includes(title))) {
        titled = true;
        continue;
      }
      if (block.level === base) {
        section = title;
        entrypoint = undefined;
        outline.sections.push(title);
        if (!sectionTitles.includes(title)) outline.misplaced.push({ at: title, found: `${"#".repeat(base)} ${title}` });
      } else if (section === summaryTitle && block.level === 2 && title === "Decisions" && !outline.decisions) {
        outline.decisions = true;
        outline.summary.push({ kind: "text", text: title });
      } else if (section === summaryTitle && block.level > 2 && outline.decisions) {
        continue;
      } else if (section === entrypointsTitle && block.level === base + 1) {
        // In the plan's layout, an entrypoint's heading opens with its number, counting from 1.
        const numbered = numberedTitle(title);
        const name = base === 1 ? numbered.name : title;
        const count = outline.entrypointInfo.length + 1;
        if (base === 1 && !numberIs(numbered.digits, count)) {
          outline.layout.push({ at: title, problem: "entrypoint-number", found: numbered.digits ? `${numbered.digits}.` : "", expected: `${count}.` });
        }
        entrypoint = { title: name, names: new Set(headingNames(block.title)), folds: [], descriptions: [] };
        subsection = -1;
        subsections = [];
        outline.entrypointInfo.push(entrypoint);
        outline.entrypoints.push(name);
        for (const target of linkTargets(block.title)) if (!pinsCommit(target)) outline.unpinned.push({ at: name, target });
      } else if (section === entrypointsTitle && entrypoint && base === 1 && block.level === 3 && subsectionOrder(title) >= 0) {
        // Formal Spec, Formal Model and Invariants, in that order, each once.
        if (outOfOrder(subsections, subsectionOrder(title))) {
          outline.layout.push({ at: entrypoint.title, problem: "subsection", found: `### ${title}`, expected: "order" });
        }
        subsection = subsectionOrder(title);
        subsections.push(subsection);
      } else if (section === entrypointsTitle && block.level >= base + 2 && title.startsWith(olderShape.invariantLabel)) {
        outline.older.push(`#### ${title}`);
      } else {
        outline.misplaced.push({ at: title, found: `${"#".repeat(block.level)} ${title}` });
      }
      continue;
    }
    if (block.kind === "fold") {
      const contents: Block[] = [];
      let depth = 1;
      for (index++; index < blocks.length; index++) {
        const inner = blocks[index]!;
        if (inner.kind === "fold") depth++;
        else if (inner.kind === "foldEnd" && --depth === 0) break;
        contents.push(inner);
      }
      if (section === glossaryTitle) outline.glossary.folds.push({ fold: block, contents });
      else if ((olderShape.titles as readonly string[]).includes(block.title ?? "")) outline.older.push(`the fold "${block.title}"`);
      // A scenario's disclosure belongs under an invariant's tests; out of one, its tests stand outside any invariant.
      else if (section === entrypointsTitle && scenarioDisclosure(block)) {
        outline.misplaced.push({ at, found: contents.some(inner => inner.kind === "code" && inner.language === "gherkin") ? "tests outside an invariant's fold" : `the fold "${block.title ?? ""}"` });
      }
      // The title of an entrypoint's own fold: "Formal spec" or "Formal model", the words its invariants' folds label
      // their groups with. A title that goes on, "Formal spec of …", is how plans titled it before, and is read the same way.
      else if (section === entrypointsTitle && entrypoint && foldKind(block.title ?? "") !== "") {
        const kind = foldKind(block.title!) as "spec" | "model";
        const late = outline.invariants.some(invariant => invariant.entrypoint === entrypoint);
        entrypoint.folds.push({ kind, fold: block, contents, late: base === 2 && late });
        if (base === 1 && block.title !== `Formal ${kind}`) outline.layout.push({ at: block.title!, problem: "subsection", found: `the title "${block.title}"`, expected: `Formal ${kind}` });
        if (base === 1 && subsection !== homeOf(kind)) outline.layout.push({ at: block.title!, problem: "subsection", found: `the fold "${block.title}"`, expected: entrypointSubsections[homeOf(kind)]! });
      } else if (section === entrypointsTitle && entrypoint) {
        outline.invariants.push(invariantOf(block, contents, entrypoint));
        // An entrypoint's invariants stand under its `### Invariants`, reported once when they don't.
        if (base === 1 && subsection !== homeOf("") && !entrypoint.misplaced) {
          entrypoint.misplaced = true;
          outline.layout.push({ at: entrypoint.title, problem: "subsection", found: `the fold "${block.title ?? ""}"`, expected: "Invariants" });
        }
      } else outline.misplaced.push({ at, found: `the fold "${block.title ?? ""}"` });
      continue;
    }
    if (block.kind === "foldEnd") continue;
    // Before the Summary: the title, the header table, and nothing a check reads.
    if (section === "") continue;
    if (section === summaryTitle) {
      if (block.kind === "code" && pictures.has(block.language)) outline.summary.push({ kind: "picture", text: block.text });
      else if (block.kind === "code") outline.code.push({ at, block });
      else if (block.kind === "text") outline.summary.push({ kind: "text", text: block.text });
      continue;
    }
    if (section === glossaryTitle) {
      if (block.kind === "text") outline.glossary.outside.push(...paragraphs(block.text).filter(paragraph => paragraph !== "---"));
      else if (block.kind === "code") outline.glossary.outside.push(quoted(block.text.split("\n")[0] ?? ""));
      continue;
    }
    if (section !== entrypointsTitle) continue;
    // Under an entrypoint's heading, around its invariants' folds: a `Still open:` line, and what a member adds, a
    // captioned figure or a labelled note.
    if (outline.older.length) continue;
    if (block.kind === "code") {
      if (block.language === "gherkin") outline.misplaced.push({ at, found: "tests outside an invariant's fold" });
      else if (!pictures.has(block.language)) outline.code.push({ at, block });
    } else if (block.kind === "text") {
      for (const stretch of block.text.split(/\n\s*\n/)) {
        // The entrypoint's one-sentence Description, a bullet of its own right under its heading. A stretch that holds
        // it is read bullet by bullet; any other stretch is read as the paragraph a reader sees, a member's note and
        // the list it opens included.
        const items = entrypoint && base === 1 ? listItems(stretch) : [];
        const described = items.some(item => descriptionBullet.test(item));
        for (const paragraph of described ? items : paragraphs(stretch)) {
          const description = described ? descriptionBullet.exec(paragraph) : null;
          if (description) {
            entrypoint!.descriptions.push({ text: description[1]!.trim(), placed: subsection === -1 && !entrypoint!.folds.length });
            continue;
          }
          const allowed = imagesOnly.test(paragraph) || paragraph === "---" || /^Still open: /.test(paragraph) || memberNote.test(paragraph);
          if (!(entrypoint && allowed)) outline.prose.push({ at, paragraph });
        }
      }
    }
  }
  return outline;
}

/** A `@test` scenario of the plan: the invariant it is under, its name, its tags and the test names it gives. */
export interface TestScenario {
  at: string;
  title: string;
  tags: string[];
  names: string[];
}

/** The scenarios of an invariant's tests. */
const scenariosIn = (invariant: Invariant) =>
  invariant.blocks.flatMap(block => block.kind === "code" && block.language === "gherkin" ? scenariosOf(block.text) : []);

/**
 * The plan's `@test` scenarios, and the files its formal groups link, as written: what `plan-tests.ts` looks up in the
 * repository, the tests each scenario names and the files whose tests the plan shows.
 */
/**
 * The scenarios that name a test, the links the formal groups and the entrypoints' folds hold, and each invariant that
 * shows no formal group, with the names its entrypoint's heading shows: the functions its tests run.
 */
export function planTests(markdown: string, options?: { operationOnly: boolean }): { scenarios: TestScenario[]; links: string[]; bare: { at: string; names: string[] }[] } {
  const outline = outlineOf(captioned(planBlocks(markdown)).blocks);
  if (options?.operationOnly && !isOperation(markdown, outline)) return { scenarios: [], links: [], bare: [] };
  const scenarios = outline.invariants.flatMap(invariant => scenariosIn(invariant)
    .filter(({ tags }) => tags.includes(testTag) && (!options?.operationOnly || tags.some(tag => checkerStatuses.includes(tag))))
    .map(scenario => ({ at: invariant.title, title: scenario.title, tags: scenario.tags, names: testNames(scenario) })));
  const contents = [
    ...outline.invariants.flatMap(({ groups }) => groups.flatMap(group => group.contents)),
    ...outline.entrypointInfo.flatMap(({ folds }) => folds.flatMap(fold => fold.contents)),
  ];
  const links = contents.flatMap(block =>
    block.kind === "text" ? linkTargetsOf(block.text) : []);
  const bare = outline.invariants.filter(invariant => !invariant.groups.length && scenariosIn(invariant).length && invariant.entrypoint.names.size)
    .map(invariant => ({ at: invariant.title, names: [...invariant.entrypoint.names] }));
  return { scenarios, links: [...new Set(links)], bare };
}

/**
 * The links of the plan's invariants' formal groups, its specs' and its models': the files its proofs are of, read as
 * {@link planTests} reads every link, but leaving out the entrypoints' own folds and the tests.
 */
export function planFormalLinks(markdown: string): string[] {
  const outline = outlineOf(captioned(planBlocks(markdown)).blocks);
  const contents = outline.invariants.flatMap(({ groups }) => groups.flatMap(group => group.contents));
  return [...new Set(contents.flatMap(block => block.kind === "text" ? linkTargetsOf(block.text) : []))];
}

/** A bullet's label: its bold opening words, the colon inside the bold or after it, any apostrophe. */
const bulletLabel = (text: string) => /^\*\*([^*]+?):?\*\*:?/.exec(text)?.[1]?.replace(/[’‘]/g, "'").trim();

/**
 * An entry of the Summary's Entrypoints bullet: the entrypoint's name and the sentence after its colon. The name is the
 * longest heading the entry opens with, then a colon, so a heading that holds a colon is read whole; an entry that opens
 * with none is cut at its first colon outside a code span.
 */
function entrypointEntry(text: string, headings: readonly string[]): { name: string; sentence: string } {
  const heading = [...headings].sort((a, b) => b.length - a.length)
    .find(title => text.startsWith(title) && /^:(?:\s|$)/.test(text.slice(title.length)));
  if (heading !== undefined) return { name: heading, sentence: text.slice(heading.length + 1).trim() };
  let inCode = false;
  for (let at = 0; at < text.length; at++) {
    if (text[at] === "`") inCode = !inCode;
    else if (!inCode && text[at] === ":" && (at + 1 === text.length || /\s/.test(text[at + 1]!))) {
      return { name: text.slice(0, at).trim(), sentence: text.slice(at + 1).trim() };
    }
  }
  return { name: text.trim(), sentence: "" };
}

/** Text compared word for word: its words as written, however its lines wrap. */
const wordForWord = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * Where the Summary breaks its form: a paragraph or a diagram before its bullets, a bullet other than its two labelled
 * ones, those two out of order or missing, an Entrypoints bullet with nothing under it, an entrypoint it names other
 * than its heading does, and an entry whose sentence isn't its entrypoint's Description word for word. What follows the
 * bullets is the user's to add: diagrams, pictures and the text that goes with them. A Summary that reads "Not written
 * yet" is a draft.
 */
function summaryProblems(
  items: Outline["summary"],
  entrypoints: readonly Entrypoint[],
  report: (problem: ShapeProblemKind, more?: Omit<ShapeProblem, "at" | "problem">) => void,
) {
  const headings = entrypoints.map(({ title }) => title);
  const stretches = items.flatMap(item => item.kind === "picture"
    ? [{ picture: true, text: item.text.split("\n").find(line => line.trim())?.trim() ?? "" }]
    : item.text.split(/\n\s*\n/).map(stretch => stretch.replace(/^\n+|\s+$/g, "")).filter(Boolean).map(text => ({ picture: false, text })));
  if (stretches.length === 1 && !stretches[0]!.picture && /^Not written yet\b/.test(stretches[0]!.text.trim())) return;
  const bullet = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/;
  const top: { label?: string; text: string; under: string[] }[] = [];
  /** Whether a member's addition, such as a diagram or a note, has ended the bullets. */
  let added = false;
  // What a member adds after the bullets stays, a list with its own labels included; a bullet labelled as one of the
  // Summary's own, or an older plan's, is the Summary's, out of its place, however it is indented or numbered.
  const owned = (lines: readonly string[]) => {
    for (const line of lines) {
      const text = bullet.exec(line)?.[2];
      const found = text === undefined ? undefined : bulletLabel(text);
      if (found !== undefined && summaryLabels.includes(found)) report("summary-label", { found, expected: "again" });
      else if (found !== undefined && olderSummaryLabels.includes(found)) report("summary-label", { found });
    }
  };
  for (const { picture, text } of stretches) {
    const lines = text.split("\n");
    if (added || picture || !bullet.test(lines[0]!)) {
      // Before the bullets nothing stands; after them, what a user adds stays.
      if (top.length) {
        added = true;
        if (!picture) owned(lines);
      } else report("summary-prose", { found: quoted(picture ? `a diagram that starts "${text}"` : lines.map(line => line.trim()).join(" ")) });
      continue;
    }
    for (const line of lines) {
      const item = bullet.exec(line);
      if (!item) {
        // A line that goes on from the item above it, as a long entry wraps.
        const last = top.at(-1);
        if (last && line.trim()) {
          if (last.under.length) last.under[last.under.length - 1] += ` ${line.trim()}`;
          else last.text += ` ${line.trim()}`;
        }
        continue;
      }
      if (item[1]!.length < 2) top.push({ label: bulletLabel(item[2]!), text: item[2]!, under: [] });
      else if (top.length) top.at(-1)!.under.push(item[2]!);
    }
  }
  // Only the two labelled bullets: each other bullet is named, so the writer takes it out.
  for (const { label, text } of top) {
    if (label === undefined) report("summary-label", { found: quoted(text), expected: "unlabelled" });
    else if (!summaryLabels.includes(label)) report("summary-label", { found: label });
  }
  const labels = top.flatMap(item => item.label !== undefined && summaryLabels.includes(item.label) ? [item.label] : []);
  const listed = (label: string) => top.find(item => item.label === label)?.under ?? [];
  const empty = summaryLists.some(label => !listed(label).length && (label !== summaryLabels[1] || headings.length));
  if (labels.join("\n") !== summaryLabels.join("\n") || empty) {
    report("summary-list", { found: labels.length ? labels.join(", ") : "" });
  }
  // Each entrypoint is named as its heading names it, character for character, so the reader finds it below, then its
  // Description, word for word, as the entrypoint's own bullet says it.
  // Entries and headings pair one to one: the n-th entry that names a heading goes with the n-th heading of that name.
  const entries = listed(summaryLabels[1]!).map(text => entrypointEntry(text, headings));
  if (labels.includes(summaryLabels[1]!)) {
    const named = new Map<string, number>();
    for (const { name } of entries) named.set(name, (named.get(name) ?? 0) + 1);
    const headed = new Map<string, number>();
    for (const heading of headings) {
      const index = headed.get(heading) ?? 0;
      headed.set(heading, index + 1);
      if (index >= (named.get(heading) ?? 0)) report("summary-entrypoint", { found: heading });
    }
    const paired = new Map<string, number>();
    for (const { name, sentence } of entries) {
      const index = paired.get(name) ?? 0;
      paired.set(name, index + 1);
      const same = entrypoints.filter(({ title }) => title === name);
      const entrypoint = same[index];
      if (!entrypoint) report("summary-other-entrypoint", { found: name, ...same.length ? { expected: "again" } : {} });
      else {
        const description = entrypoint.descriptions[0]?.text;
        if (description && wordForWord(sentence) !== wordForWord(description)) {
          report("summary-description", { found: sentence, expected: description, entrypoints: [name] });
        }
      }
    }
  }
}

/** Where the Glossary's fold breaks its form: its opening line, its closing subsections, and each entry's form. */
function glossaryProblems(contents: readonly Block[], report: (problem: ShapeProblemKind, more?: Omit<ShapeProblem, "at" | "problem">) => void) {
  const lines = contents.flatMap(block => block.kind === "text" ? block.text.split("\n").map(line => line.trim()) : []);
  for (const block of contents) if (block.kind === "code") report("glossary-code", { found: quoted(block.text.split("\n")[0] ?? "") });
  // Each subsection and the paragraphs under it; the opening line comes before the first.
  const parts: { heading: string; paragraphs: string[][] }[] = [{ heading: "", paragraphs: [] }];
  let paragraph: string[] = [];
  const close = () => {
    if (paragraph.length) parts.at(-1)!.paragraphs.push(paragraph);
    paragraph = [];
  };
  for (const line of lines) {
    const heading = /^(#{2,3})\s+(.+)$/.exec(line);
    if (heading) {
      close();
      // The Glossary's subsections are `##` headings, a level under its section.
      if (heading[1] === "###") report("glossary-section", { found: `### ${heading[2]!.trim()}`, expected: "##" });
      parts.push({ heading: heading[2]!.trim(), paragraphs: [] });
    } else if (!line) close();
    else paragraph.push(line);
  }
  close();
  const [opening, ...subsections] = parts;
  const first = opening!.paragraphs[0]?.join(" ");
  if (first !== glossaryOpening) report("glossary-opening", { found: quoted(first ?? "") });
  for (const extra of opening!.paragraphs.slice(1)) report("glossary-preamble", { found: quoted(extra.join(" ")) });
  // The clusters come first, then the closing subsections, each once and in order.
  const closing = subsections.filter(part => glossaryClosing.includes(part.heading)).map(part => part.heading);
  const firstClosing = subsections.findIndex(part => glossaryClosing.includes(part.heading));
  const inOrder = closing.join("\n") === glossaryClosing.join("\n")
    && subsections.slice(firstClosing).every(part => glossaryClosing.includes(part.heading));
  if (!inOrder) report("glossary-section", { found: closing.join(", ") });
  for (const { heading, paragraphs: entries } of subsections) {
    for (const entry of entries) {
      const text = entry.join(" ");
      const fits = heading === "Relationships" || heading === "Flagged ambiguities"
        ? entry[0]!.startsWith("- ")
        : heading === "Trusted Computing Base"
          // Canonical Markdown writes the emphasis with underscores, `_(assumed)_`.
          ? /^\*\*[^*]+\*\*\s+(\*|_)\((?:assumed|confirmed)\)\1:$/.test(entry[0]!) && entry.length > 1
            && new RegExp(String.raw`→\s*${link}(?:[\s,]+${link})*\s*$`).test(text)
          : /^\*\*[^*]+\*\*:$/.test(entry[0]!) && entry.length > 1 && entry.slice(1, -1).every(line => !line.startsWith("_Avoid_"));
      if (!fits) report("glossary-entry", { found: quoted(text), expected: heading });
      else if (heading === "Trusted Computing Base") {
        for (const target of linkTargets(text)) if (!pinsCommit(target)) report("link-ref", { found: target });
      }
    }
  }
}

/** What the plan breaks of create-plan-artifact's shape, and the contracts it couldn't read. */
export interface ShapeCheck {
  problems: ShapeProblem[];
  unread: Unread[];
}

/** The status a scenario's tags name, the first one it carries. */
const statusOf = (scenario: Scenario) => scenario.tags.find(tag => statusTags.includes(tag));

/** The statuses a `@test` takes, from the checker, and the ones a test that runs the code takes, from its run. */
const checkerStatuses: readonly string[] = ["proved", "checked", "refuted", "planned"];
const runStatuses: readonly string[] = ["passed", "failed", "planned"];

const isOperation = (markdown: string, outline: Outline) =>
  planStatus(markdown) !== undefined && outline.decisions && outline.entrypoints.length === 1;

/** Whether a stretch of blocks reads "Not written yet" alone, as a draft's group or fold does. */
const draftText = (blocks: readonly Block[]) => {
  const texts = blocks.flatMap(block => block.kind === "text" ? paragraphs(block.text) : []);
  return blocks.every(block => block.kind === "text") && texts.length === 1 && /^Not written yet\b/.test(texts[0]!);
};

/**
 * Where a plan breaks create-plan-artifact's shape: a section missing or out of place, the older shape, an entrypoint
 * unnumbered or a fold outside its subsection, a description or code outside its place, an invariant's fold out of its
 * form (its title, its fold, a count of its tests, its groups, its tests' disclosures), an
 * invariant without tests, a test without its status, a formal group missing or out of place, a formal group's
 * description or opening, an entrypoint contract cut with `...`, shown on another function, missing or trusted, a link
 * to code that names no commit, a computer use test without its storyboard, and a Glossary out of its form.
 */
export async function planShapeProblems(
  markdown: string,
  signal: AbortSignal = new AbortController().signal,
  reads: AnnotationReads = new Map(),
  operation?: { glossaryCount: number },
): Promise<ShapeCheck> {
  const figures = captioned(planBlocks(markdown));
  const outline = outlineOf(figures.blocks);
  const problems: ShapeProblem[] = [];
  const unread: Unread[] = [];
  const report = (at: string, problem: ShapeProblemKind, more: Omit<ShapeProblem, "at" | "problem"> = {}) =>
    problems.push({ at, problem, ...more });

  if (operation && !isOperation(markdown, outline)) report("plan", "operation");
  const expected = [summaryTitle, entrypointsTitle, glossaryTitle];
  for (const title of expected) if (!outline.sections.includes(title)) report("plan", "missing", { found: title });
  const known = outline.sections.filter(title => expected.includes(title));
  if (known.join("\n") !== expected.filter(title => known.includes(title)).join("\n")) {
    report("plan", "section", { found: known.map(title => `# ${title}`).join(", ") });
  }
  if (outline.older.length) {
    report("plan", "older-shape", { found: `${outline.older[0]}${outline.older.length > 1 ? ` and ${outline.older.length - 1} more` : ""}` });
  }
  for (const { at, problem, found, expected } of outline.layout) report(at, problem, { found, expected });
  // Each entrypoint has one Description right under its heading: one sentence, ending with a period.
  if (!outline.older.length) {
    for (const { title, descriptions } of outline.entrypointInfo) {
      const [first, ...more] = descriptions;
      if (!first?.text) report(title, "entrypoint-description", { found: "", expected: "missing" });
      else {
        if (!first.placed) report(title, "entrypoint-description", { found: first.text, expected: "placement" });
        if (!oneSentence(first.text)) report(title, "entrypoint-description", { found: first.text, expected: "sentence" });
      }
      for (const other of more) report(title, "entrypoint-description", { found: other.text, expected: "second" });
    }
  }
  if (outline.sections.includes(summaryTitle)) {
    summaryProblems(outline.summary, outline.entrypointInfo, (problem, more) => report(summaryTitle, problem, more));
  }
  for (const { at, what } of figures.uncaptioned) report(at, "caption", { found: what });
  for (const { at, found } of outline.misplaced) report(at, "section", { found });
  for (const { at, paragraph } of outline.prose) report(at, "prose", { found: quoted(paragraph) });
  for (const { at, block } of outline.code) report(at, "code", { found: quoted(block.text.split("\n").find(line => line.trim()) ?? block.language) });
  for (const { at, target } of outline.unpinned) report(at, "link-ref", { found: target });

  for (const invariant of outline.invariants) {
    const { title, fold, blocks, groups } = invariant;
    const at = title || invariant.entrypoint.title;
    if (!title.trim()) report(at, "invariant-title", { found: "" });
    else if (title.startsWith(olderShape.invariantLabel)) report(at, "invariant-title", { found: "label" });
    else if (titleMarkdown.test(title)) report(at, "invariant-title", { found: "markdown" });
    else if ([...title].length > invariantTitleLimit) report(at, "invariant-title", { found: `${[...title].length}` });
    if (fold.open) report(at, "fold", { found: "<details open>" });
    if (invariant.nested.length) report(at, "nested-fold", { found: invariant.nested[0] });
    // Under its tests, each scenario is a disclosure of its own, titled with the scenario's name.
    for (const name of invariant.bare) report(at, "scenario-fold", { found: "outside", expected: name });
    for (const { title: summary, gherkin, open } of invariant.disclosures) {
      const inside = gherkin.flatMap(block => scenariosOf(block.text));
      // Each stays closed until a reader opens it, and its summary holds at most a fold title's length.
      if (open) report(at, "scenario-fold", { found: "open", expected: summary });
      if ([...summary].length > invariantTitleLimit) report(at, "scenario-summary", { found: `${[...summary].length}`, expected: "length" });
      if (inside.length !== 1) report(at, "scenario-fold", { found: String(inside.length), expected: summary });
      else if (summary !== `Scenario: ${inside[0]!.title}`) report(at, "scenario-summary", { found: summary, expected: `Scenario: ${inside[0]!.title}` });
    }
    // Every invariant opens with its diagram, of the kind its rule needs; a draft's waits until it is written.
    const unwritten = blocks.every(block => block.kind === "text" && paragraphs(block.text).every(paragraph => /^Not written yet\b/.test(paragraph)));
    if (!invariant.pictured && !(unwritten && !groups.length)) report(at, "diagram", { entrypoints: [invariant.entrypoint.title] });
    for (const paragraph of blocks.flatMap(block => block.kind === "text" ? paragraphs(block.text) : [])) {
      // A count of the fold's tests, as plans once opened a fold with: the scenarios' tags carry the evidence now.
      if (countLine.test(paragraph)) report(at, "evidence-line", { found: quoted(paragraph) });
      else if (!allowedInInvariant(paragraph)) report(at, "prose", { found: quoted(paragraph) });
    }
    for (const block of blocks) {
      if (block.kind === "code" && block.language !== "gherkin" && !pictures.has(block.language)) {
        report(at, "code", { found: quoted(block.text.split("\n").find(line => line.trim()) ?? block.language) });
      }
    }
    const draft = blocks.some(block => block.kind === "text" && paragraphs(block.text).some(paragraph => /^Not written yet\b/.test(paragraph)));

    // The groups: the formal spec, then the formal model, as they apply, then the tests, each once.
    const order = ["spec", "model", "tests"];
    const kinds = invariant.labels.map(label => groupOf(`**${label}**`)!.kind);
    const ordered = kinds.every((kind, index) => index === 0 || order.indexOf(kind) > order.indexOf(kinds[index - 1]!));
    if (!ordered) report(at, "group", { found: invariant.labels.join(", ") });
    else if (invariant.testsOutside || (!invariant.tested && !draft && blocks.some(block => block.kind === "code" && block.language === "gherkin"))) {
      report(at, "group", { found: "tests" });
    }

    const scenarios = scenariosIn(invariant);
    if (!scenarios.length && !draft) report(at, "evidence");
    if (scenarios.some(scenario => statusOf(scenario) === undefined)) report(at, "status");
    // Each scenario carries one status, of its kind: a `@test` the checker's, a test that runs the code a run's.
    for (const { tags } of scenarios) {
      const statuses = tags.filter(tag => statusTags.includes(tag));
      const kind = tags.includes(testTag) ? testTag : tags.find(tag => empiricalTags.includes(tag) || computerUseTags.includes(tag));
      const allowed = kind === testTag ? checkerStatuses : runStatuses;
      if (statuses.length > 1) report(at, "status", { found: statuses.map(tag => `@${tag}`).join(" "), expected: "one" });
      else if (statuses.length && !kind) report(at, "status", { found: `@${statuses[0]}`, expected: "kind" });
      else if (statuses.length && !allowed.includes(statuses[0]!)) report(at, "status", { found: `@${kind} @${statuses[0]}`, expected: "of its kind" });
    }
    // The formal groups a statement's `@test` scenarios are checked against, each what its code is: proved needs a
    // spec, checked a model.
    const formal = scenarios.filter(({ tags }) => tags.includes(testTag));
    for (const scenario of formal) if (testNames(scenario).length !== 1) report(at, "test-name", { found: scenario.title });
    const needs = (status: string, kind: "spec" | "model") => formal.some(({ tags }) => tags.includes(status)) && !groups.some(group => group.kind === kind);
    if (formal.length && !groups.length && !draft) report(at, "formal", { found: "" });
    else if (needs("proved", "spec") || needs("checked", "model")) report(at, "formal", { found: "kind" });
    const computerUse = scenarios.some(({ tags }) => tags.some(tag => computerUseTags.includes(tag)));
    // A computer use test's storyboard stands under the tests; the invariant's own diagram, above them, isn't it.
    if (computerUse && !invariant.storyboarded) report(at, "storyboard");

  }

  const annotations: Annotations = {};
  const readable = async (grammar: Grammar) => {
    const tool = annotated.get(grammar);
    if (!tool) return true;
    try {
      Object.assign(annotations, { [tool]: await readAnnotations(tool, signal, reads) });
      return true;
    } catch (error) {
      if (signal.aborted) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      if (!unread.some(entry => entry.contracts === annotationsFor[tool].contracts)) {
        unread.push({ contracts: annotationsFor[tool].contracts, reason });
      }
      return false;
    }
  };
  const directory = await mkdtemp(join(tmpdir(), "pdd-kit-folds-"));
  let files = 0;
  const fileOf = (extension: string) => join(directory, `code-${files++}.${extension}`);
  /** A code block as a file its grammar reads, as `contract-names.ts` writes it. */
  const codeOf = async (grammar: Grammar, text: string): Promise<Code> => {
    const file = fileOf(grammar.extension);
    await writeFile(file, text);
    const read = grammar.prepare ? await grammar.prepare(file, text, signal) : text;
    if (read !== text) await writeFile(file, read);
    return { file, text: read, annotations, signal, clauseFile: fileOf };
  };
  /** The functions a code block declares, in the order it declares them. */
  const declared = async (grammar: Grammar, code: Code) => {
    const { matches } = await nodesOfKinds(grammar.declarations, grammar.fields, [code.file], signal);
    return [...matches].sort((a, b) => a.byteStart < b.byteStart ? -1 : a.byteStart > b.byteStart ? 1 : 0)
      .flatMap(match => grammar.declared(match) ?? []);
  };
  /** The names a code block declares: a function's in its grammar, a model's definitions line by line. */
  const names = new Map<CodeBlock, Promise<string[]>>();
  const declaredIn = (block: CodeBlock) => {
    let found = names.get(block);
    if (!found) {
      const grammar = grammars[block.language];
      const whole = block.text.split("\n").filter(line => !elision.test(line)).join("\n");
      found = grammar
        ? codeOf(grammar, whole).then(code => declared(grammar, code))
        : Promise.resolve(modelDeclarations(block.text, block.language).map(({ name }) => name));
      names.set(block, found);
    }
    return found;
  };
  /**
   * Whether an invariant's formal spec quotes a callee's contract alone: the invariant is one the proofs assume, which
   * only tests that run the code check, and the group opens with a contract other than the entrypoint's whose promise
   * comment is the invariant's sentence, such as a trusted piece's.
   */
  const standaloneCallee = async (invariant: Invariant, opening: CodeBlock, ownContract: (block: CodeBlock, first: boolean) => Promise<boolean>) =>
    !scenariosIn(invariant).some(({ tags }) => tags.includes(testTag))
    && !await ownContract(opening, true)
    && commentsOf(opening.text, opening.language).some(comment => comment.promise && !isNote(comment) && holds(comment.lines, invariant.title));
  try {
    // The annotations. Each entrypoint's own fold shows its whole contract, every promise annotated with the sentence of
    // the invariant it states; each invariant's fold shows the same lines with its own sentence alone.
    /** Whether a group is written: not a draft, nor code marked `// proposed`, which has no clause yet. */
    const writtenGroup = (contents: readonly Block[]) => !draftText(contents)
      && !contents.some(block => block.kind === "code" && proposed.test(block.text));
    /** A block's code without its comments, the same in both views of it. */
    const uncommented = (block: CodeBlock) => {
      const comment = new Set(commentsOf(block.text, block.language).flatMap(found => found.span));
      return block.text.split("\n").filter((_, index) => !comment.has(index)).map(line => line.trimEnd()).filter(Boolean).join("\n");
    };
    /** A block's first line of code past its comments and attributes, such as a signature, which names what it declares. */
    const codeLine = (block: CodeBlock) => uncommented(block).split("\n").map(line => line.trim()).find(line => !/^(?:#!?\[|\[|@)/.test(line)) ?? "";
    /** A block's code as two views of it compare: each line without trailing spaces, blank lines dropped. */
    const comparable = (text: string) => text.split("\n").map(line => line.trimEnd()).filter(Boolean).join("\n");
    for (const entrypoint of outline.entrypointInfo) {
      const own = outline.invariants.filter(invariant => invariant.entrypoint === entrypoint);
      /** Whether a block shows the entrypoint's own contract: it declares a name the heading shows, or it opens a group under a heading that shows none. */
      const ownContract = async (block: CodeBlock, first: boolean) =>
        entrypoint.names.size ? (await declaredIn(block)).some(name => entrypoint.names.has(name)) : first;
      for (const kind of ["spec", "model"] as const) {
        const checked = own.filter(invariant => invariant.groups.some(group => group.kind === kind && writtenGroup(group.contents)));
        // The entrypoint's fold annotates the invariants its own contract or model states; one a callee's contract
        // states, such as a trusted piece's, is quoted in its own fold.
        const stated: typeof checked = [];
        for (const invariant of checked) {
          const group = invariant.groups.find(candidate => candidate.kind === kind && writtenGroup(candidate.contents))!;
          const opening = group.contents.find((block): block is CodeBlock => block.kind === "code");
          if (kind === "model" || !opening || !await standaloneCallee(invariant, opening, ownContract)) stated.push(invariant);
        }
        const folds = entrypoint.folds.filter(fold => fold.kind === kind);
        const name = `Formal ${kind}`;
        if (!folds.length) {
          // An entrypoint whose invariants callees' contracts state alone has no contract of its own to show.
          if (stated.length) report(entrypoint.title, "entrypoint-fold", { found: "", expected: name });
          continue;
        }
        for (const { fold, contents, late } of folds) {
          const at = fold.title ?? entrypoint.title;
          if (late) report(at, "entrypoint-fold", { found: "late", expected: name });
          if (fold.open) report(at, "fold", { found: "<details open>" });
          for (const paragraph of contents.flatMap(block => block.kind === "text" ? paragraphs(block.text) : [])) {
            if (linksOnly.test(paragraph)) {
              for (const target of linkTargets(paragraph)) if (!pinsCommit(target)) report(at, "link-ref", { found: target });
            } else if (!memberNote.test(paragraph) && !/^Not written yet\b/.test(paragraph)) report(at, "description", { found: quoted(paragraph) });
          }
          if (!writtenGroup(contents)) continue;
          // Any invariant of the plan may annotate the contract, as one several headings show carries each one's; each
          // invariant of this entrypoint its contract states must.
          const titles = new Set(outline.invariants.map(invariant => sentence(invariant.title)).filter(Boolean));
          const code = contents.filter((block): block is CodeBlock => block.kind === "code");
          // The fold opens with the entrypoint's own contract, whole, rather than a stand-in such as a step it calls.
          if (kind === "spec" && code[0] && grammars[code[0].language] && !await ownContract(code[0], true)) {
            report(at, "other-function", { found: (await declaredIn(code[0]))[0] ?? codeLine(code[0]), entrypoints: [...entrypoint.names] });
          }
          for (const block of code) {
            if (await ownContract(block, block === code[0]) && block.text.split("\n").some(line => elision.test(line))) report(at, "elided");
          }
          const comments = code.flatMap(block => commentsOf(block.text, block.language));
          // Every promise is annotated with one of this entrypoint's invariants, and each of them annotates a promise.
          const found = new Set<string>();
          for (const comment of comments) {
            if (kind === "spec" ? !comment.promise || isNote(comment) : !sentencesOf(comment.lines, titles)) continue;
            const runs = sentencesOf(comment.lines, titles);
            if (runs) for (const run of runs) found.add(run.text);
            else report(at, "annotation-unknown", { found: comment.lines.join(" "), expected: closest(comment.lines.join(" "), outline.invariants.map(({ title }) => title)) ?? "" });
          }
          const promises = comments.filter(comment => comment.promise && !isNote(comment)).map(comment => comment.lines.join(" "));
          for (const invariant of stated) {
            if (found.has(sentence(invariant.title))) continue;
            const near = closest(invariant.title, promises.length ? promises : comments.map(comment => comment.lines.join(" ")));
            report(at, "annotation-missing", { expected: invariant.title, ...near === undefined ? {} : { found: near } });
          }
          // Each invariant's fold shows the same code with its own sentence alone: every block it shares with the
          // entrypoint's fold, matched by the item it declares, and the entrypoint's own contract always.
          const declaring = await Promise.all(code.map(block => declaredIn(block)));
          const places = linkedPlaces(contents);
          for (const invariant of checked) {
            const group = invariant.groups.find(candidate => candidate.kind === kind && writtenGroup(candidate.contents));
            if (!group) continue;
            const own = linkedPlaces(group.contents);
            for (const [index, block] of group.contents.filter((inner): inner is CodeBlock => inner.kind === "code").entries()) {
              const shown = await declaredIn(block);
              // Two files may declare the same name, such as `Sorted` in a spec and its model: then the block's own link
              // picks the one whose file and lines it names, and when it names none of them, or several, nothing is picked.
              const named = code.filter((_, at) => declaring[at]!.some(name => shown.includes(name)));
              const mine = own.get(block)!.map(codePlace);
              const linked = named.length > 1 ? named.filter(candidate => places.get(candidate)!.some(target => mine.includes(codePlace(target)))) : named;
              if (named.length > 1 && linked.length !== 1) {
                report(invariant.title, "annotation-ambiguous", { found: quoted(codeLine(block)), expected: [...new Set(named.flatMap(candidate => places.get(candidate)!.map(shownPlace)))].join(", ") });
                break;
              }
              const source = shown.length
                ? linked[0]
                : code.find(candidate => uncommented(candidate) === uncommented(block)) ?? code.find(candidate => codeLine(candidate) === codeLine(block));
              // A callee's contract or a spec function the entrypoint's fold doesn't show is the invariant's own to quote.
              if (!source && !(kind === "spec" && await ownContract(block, index === 0))) continue;
              if (!source || comparable(block.text) !== comparable(keepingOnly(source.text, source.language, invariant.title, titles))) {
                report(invariant.title, "annotation-view", { found: quoted(codeLine(block)), expected: at });
                break;
              }
            }
          }
        }
      }
    }
    // Inside an invariant's fold, its own sentence is the one promise comment its code shows.
    for (const invariant of outline.invariants) {
      const at = invariant.title || invariant.entrypoint.title;
      const written = invariant.groups.filter(group => writtenGroup(group.contents));
      if (!written.length || !invariant.title.trim()) continue;
      const others = new Set(outline.invariants.filter(other => other !== invariant).map(other => sentence(other.title)));
      const mine = new Set([sentence(invariant.title)]);
      const comments = written.flatMap(group => group.contents.flatMap(block => block.kind === "code"
        ? commentsOf(block.text, block.language).map(comment => ({ comment, model: group.kind === "model" })) : []));
      let held = false;
      for (const { comment, model } of comments) {
        // A spec states the invariant in a promise's comment; a model, in any comment above what states it.
        if (holds(comment.lines, invariant.title) && (model || (comment.promise && !isNote(comment)))) held = true;
        const promise = model ? comment.lines.some((_, start) => [...others].some(other => holds(comment.lines.slice(start), other))) : comment.promise && !isNote(comment);
        if (promise && !sentencesOf(comment.lines, mine)) report(at, "annotation-other", { found: comment.lines.join(" "), expected: invariant.title });
      }
      if (!held) {
        const promises = comments.filter(({ comment }) => comment.promise && !isNote(comment)).map(({ comment }) => comment.lines.join(" "));
        const near = closest(invariant.title, promises.length ? promises : comments.map(({ comment }) => comment.lines.join(" ")));
        report(at, "annotation-missing", { expected: invariant.title, ...near === undefined ? {} : { found: near } });
      }
    }

    const { folds, outside } = outline.glossary;
    if (outside.length || folds.length !== (operation?.glossaryCount ?? 1)) report(glossaryTitle, "glossary", { found: outside[0] ?? "" });
    for (const { fold, contents } of folds) {
      if (fold.title !== glossaryFoldTitle || fold.open) {
        report(glossaryTitle, "title", { found: fold.title ?? "", expected: glossaryFoldTitle });
      }
      glossaryProblems(contents, (problem, more) => report(glossaryTitle, problem, more));
    }

    for (const invariant of outline.invariants) {
      const at = invariant.title || invariant.entrypoint.title;
      const { entrypoint } = invariant;
      // An invariant only tests that run the code check shows the contract the proofs assume, which may be trusted.
      const assumed = !scenariosIn(invariant).some(({ tags }) => tags.includes(testTag));
      for (const { kind, label, contents } of invariant.groups) {
        // A draft holds one line saying the spec isn't written yet, in place of the spec.
        const draft = draftText(contents);
        // The group as the reader goes through it: each link, then the code it links.
        const items: ({ kind: "link" } | CodeBlock)[] = [];
        /** The model files the group shows, each once: a link followed by a block of a model's language. */
        const files = new Set<string>();
        let linked: string[] = [];
        for (const block of contents) {
          if (block.kind === "code") {
            items.push(block);
            if (modelLanguages.has(block.language)) for (const file of linked) if (modelFile.test(file.replace(/#.*$/, ""))) files.add(file.replace(/#.*$/, ""));
            linked = [];
          } else if (block.kind === "text" && !draft) {
            for (const paragraph of paragraphs(block.text)) {
              if (linksOnly.test(paragraph)) {
                items.push({ kind: "link" });
                linked = linkTargets(paragraph);
                for (const target of linked) if (!pinsCommit(target)) report(at, "link-ref", { found: target });
              } else if (!memberNote.test(paragraph)) report(at, "description", { found: quoted(paragraph) });
            }
          }
        }
        const code = items.filter((item): item is CodeBlock => item.kind === "code");
        const model = kind === "model";
        // How many formal specs the group shows: the entrypoint contracts in it; a model's, the model files.
        let count = model ? Math.max(files.size, 1) : 1;
        const opening = items[0];
        const first = items[1];
        if (!draft && (opening?.kind !== "link" || first?.kind !== "code")) report(at, "opening", { found: label });
        else if (!draft && first?.kind === "code") {
          if (first.text.split("\n").some(line => elision.test(line))) report(at, "elided");
          const grammar = model ? undefined : grammars[first.language];
          if (grammar) {
            const opens = (await declared(grammar, await codeOf(grammar, first.text)))[0];
            if (opens === undefined) report(at, "opening", { found: label });
            else if (entrypoint.names.size && !entrypoint.names.has(opens)) {
              // A callee's contract that states an invariant the proofs assume, such as a trusted piece's, may stand
              // alone in its fold; it still states a contract.
              const ownContract = async (block: CodeBlock) => (await declaredIn(block)).some(found => entrypoint.names.has(found));
              if (!await standaloneCallee(invariant, first, ownContract)) report(at, "other-function", { found: opens, entrypoints: [...entrypoint.names] });
              else if (!proposed.test(first.text) && await readable(grammar) && !await grammar.contract(await codeOf(grammar, first.text))) {
                report(at, "no-contract", { found: opens });
              }
            } else {
              // The group's entrypoint contracts: the first block, and each further one that declares a name the
              // entrypoint's heading shows. Each is shown whole, states a contract, and is never one Verus trusts.
              const contracts: { block: CodeBlock; name: string }[] = [{ block: first, name: opens }];
              for (const block of code.slice(1)) {
                const its = grammars[block.language];
                if (!its) continue;
                // Read without its elided lines, which keep a grammar from reading the declaration they cut.
                const whole = block.text.split("\n").filter(line => !elision.test(line)).join("\n");
                const name = (await declared(its, await codeOf(its, whole))).find(found => entrypoint.names.has(found));
                if (name !== undefined) contracts.push({ block, name });
              }
              count = contracts.length;
              for (const [index, { block, name }] of contracts.entries()) {
                const its = grammars[block.language]!;
                if (index > 0 && block.text.split("\n").some(line => elision.test(line))) report(at, "elided");
                const read = await codeOf(its, block.text);
                // Whether the code states a contract is read as its tool writes one, which needs the tool's source.
                if (!proposed.test(block.text) && await readable(its) && !await its.contract(read)) {
                  report(at, "no-contract", { found: name });
                }
                // A stub without a reason is the body still to be proved; one with a `// TRUSTED:` reason stays trusted.
                if (its === grammars.verus && !assumed && trustedReason.test(block.text)) {
                  const attributes = await nodesOfKinds(["attribute_item"], [], [read.file], signal);
                  if (attributes.matches.some(({ text }) => verusExternal.test(text))) report(at, "external-body", { found: name });
                }
              }
            }
          }
        }
        // A test is a scenario under "**Tests**", never code in a formal group: a block marked as one, or one that
        // declares one.
        for (const block of code) {
          const grammar = grammars[block.language];
          const whole = block.text.split("\n").filter(line => !elision.test(line)).join("\n");
          const names = grammar
            ? await declared(grammar, await codeOf(grammar, whole))
            : modelDeclarations(block.text, block.language).map(({ name }) => name);
          const marker = testMarkers.find(marker => block.text.includes(marker));
          const test = names.find(name => testName(name)) ?? (marker === undefined ? undefined : names[0] ?? marker);
          if (test !== undefined) {
            report(at, "test-in-spec", { found: test });
            break;
          }
        }
        const expectedLabel = groupLabel(kind, count);
        if (!draft && label !== expectedLabel) report(at, "group", { found: label, expected: expectedLabel });
      }
    }
    return { problems, unread };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** The Summary's bullets, as a message names them. */
const summaryForm = `${summaryLabels.map(label => `"**${label}:**"`).join(" and ")}, in that order, with each entrypoint a bullet under "**${summaryLabels[1]}:**": its heading's text after the number, a colon, and its Description word for word`;

/** What a plan's writer is told to change, one line per problem. */
export function planShapeMessage(problems: readonly ShapeProblem[]): string {
  const fix = ({ problem, found, entrypoints, expected }: ShapeProblem) => {
    switch (problem) {
      case "missing":
        return `add its "# ${found}" section`;
      case "operation":
        return `start each operation plan with "Status: draft" or "Status: ready to prove", put "## Decisions" in the Summary and give exactly one entrypoint under "# Entrypoints"`;
      case "glossary-link":
        return `link "${found}" to a readable Markdown file in this module or a parent under plans/, without symbolic links, with one folded "# Glossary"`;
      case "older-shape":
        return `rewrite the plan in its layout: after its title, "# ${summaryTitle}", "# ${entrypointsTitle}" and "# ${glossaryTitle}"; under "# ${entrypointsTitle}", "## 1. <entrypoint>" and on, each with its one-sentence "- **${descriptionLabel}:**" right under it, which the Summary's entry repeats, then "### Formal Spec" and "### Formal Model" holding its own folds, as they apply, then "### Invariants" holding one fold per invariant, a closed \`<details>\` whose \`<summary>\` is the invariant as one plain sentence, opening with its captioned diagram, holding "**${groupLabel("spec")}**", "**${groupLabel("model")}**" and "**${groupLabel("tests")}**" with one disclosure per scenario, and no count of its tests; the Glossary's subsections are "##" headings. The plan has ${found}`;
      case "caption":
        return `caption ${found}: put a "**Caption:**" line right under it. Say in one or two sentences, in plain words, what it shows and the one thing to notice, and what each color means when it uses colors`;
      case "summary-prose":
        return `open the Summary with its bullets, and move ${found?.startsWith("a diagram") ? found : `"${found}"`} into them or after them: ${summaryForm}`;
      case "summary-list":
        return `write the Summary as its two bullets: ${summaryForm}; it has ${found ? `"${found}"` : "none of them"}`;
      case "summary-label":
        if (expected === "again") return `keep the Summary's "**${found}:**" bullet once, in its two bullets at the top, and take out the one after what a member added`;
        return expected === "unlabelled"
          ? `take the bullet "${found}" out of the Summary, which holds only ${summaryForm}`
          : `take "**${found}:**" out of the Summary, which holds only ${summaryLabels.map(label => `"**${label}:**"`).join(" and ")}: what the proofs assume is the Glossary's Trusted Computing Base, and each invariant's fold shows how it is checked`;
      case "summary-description":
        return `end the Summary's entry for ${entrypoints?.[0] ?? "the entrypoint"} with its Description, word for word: "${expected}"; the entry reads "${found}"`;
      case "entrypoint-description":
        return expected === "missing"
          ? `give the entrypoint its Description, one bullet right under its heading, before its "###" subsections: "- **${descriptionLabel}:** <one sentence on what it does for its caller>", which the Summary repeats`
          : expected === "second"
            ? `keep one Description for the entrypoint; take out the second, "${found}"`
            : expected === "placement"
              ? `move the entrypoint's Description right under its heading, before its "###" subsections`
              : `write the entrypoint's Description as one sentence that ends with a period; it reads "${found}"`;
      case "diagram":
        return `open the invariant's fold, under the entrypoint ${entrypoints?.[0] ?? ""}, with its diagram: any diagram or picture that shows the invariant best, with its "**Caption:**" line right under it, before "**${groupLabel("spec")}**", "**${groupLabel("model")}**" and "**${groupLabel("tests")}**"; a test's storyboard doesn't count`;
      case "summary-entrypoint":
        return `name the entrypoint ${found} in the Summary's "**${summaryLabels[1]}:**" bullet, as its "##" heading writes it after its number, then a colon and its Description, word for word`;
      case "summary-other-entrypoint":
        if (expected === "again") return `take the second entry for ${found} out of the Summary's "**${summaryLabels[1]}:**" bullet: each entrypoint's heading has one entry`;
        return `write ${found} in the Summary's "**${summaryLabels[1]}:**" bullet as an entrypoint's "##" heading writes it after its number, character for character, so the reader finds it below`;
      case "section":
        return `take "${found}" out of the plan's shape: its sections are "# ${summaryTitle}", "# ${entrypointsTitle}" (a numbered "##" heading per entrypoint, with its "### Formal Spec", "### Formal Model" and "### Invariants") and "# ${glossaryTitle}", in that order`;
      case "entrypoint-number":
        return `number the entrypoint's heading "## ${expected} …", counting from 1 in order${found ? `; it reads "${found}"` : ""}`;
      case "subsection":
        return expected === "order"
          ? `put the entrypoint's subsections in their order, each once: "### Formal Spec", "### Formal Model", "### Invariants"; "${found}" is out of it`
          : found?.startsWith("the title")
            ? `title the entrypoint's fold "${expected}", as its invariants' folds label the same group; it has ${found}`
            : `move ${found} under the entrypoint's "### ${expected}"`;
      case "invariant-title":
        return found === "label"
          ? `title the fold with the invariant's sentence alone, without "${olderShape.invariantLabel}"`
          : found === "markdown"
            ? "write the fold's title as plain text, since a fold shows its title as typed: code names without backticks, no emphasis, no links"
            : found
              ? `shorten the fold's title to ${invariantTitleLimit} characters at most; it has ${found}`
              : "title the fold with the invariant as one plain sentence";
      case "fold":
        return `write the fold as a closed \`<details>\` whose \`<summary>\` is the invariant as one plain sentence, which shows its title alone until a reader opens it; it has ${found}`;
      case "nested-fold":
        return `take the fold "${found}" out of the invariant's fold: its groups are the bold labels "**${groupLabel("spec")}**", "**${groupLabel("model")}**" and "**${groupLabel("tests")}**" inside the one fold`;
      case "scenario-fold":
        return found === "outside"
          ? `put the scenario "${expected}" in a disclosure of its own under "**${groupLabel("tests")}**", its summary "Scenario: ${expected}" (\`<details><summary>Scenario: ${expected}</summary>\`), holding its Gherkin`
          : found === "open"
            ? `write the disclosure "${expected}" closed, \`<details>\` without \`open\`, so it shows its summary alone until a reader opens it`
            : `the disclosure "${expected}" holds ${found === "0" ? "no scenario" : `${found} scenarios`}: each holds one scenario's Gherkin, its summary "Scenario: " and that scenario's name`;
      case "scenario-summary":
        return expected === "length"
          ? `shorten the scenario's name, so its disclosure's summary, "Scenario: " and the name, holds ${invariantTitleLimit} characters at most; it has ${found}`
          : `title the disclosure "${expected}", "Scenario: " and its scenario's name as the Gherkin writes it; it reads "${found}"`;
      case "evidence-line":
        return `take out the line "${found}": a fold holds no count of its tests, since each scenario's tags carry its evidence`;
      case "group":
        return found === "tests"
          ? `put the invariant's tests, every scenario and storyboard, under the label "**${groupLabel("tests")}**", after its formal spec or model`
          : expected
            ? `label the group "**${expected}**"; it is labelled "**${found}**"`
            : `write the invariant's groups once each, in this order: "**${groupLabel("spec")}**", "**${groupLabel("model")}**", as they apply, then "**${groupLabel("tests")}**"; it has ${found}`;
      case "entrypoint-fold":
        return found === "late"
          ? `move "${expected}" right under the entrypoint's heading, before its first invariant's fold`
          : `add the fold "${expected}" under the entrypoint's "### ${expected?.startsWith("Formal model") ? "Formal Model" : "Formal Spec"}", before its "### Invariants": a link to the entrypoint's lines and its whole contract, the comment above each promising clause the sentence of the invariant it states, in a closed \`<details>\` whose \`<summary>\` is "${expected}"`;
      case "annotation-other":
        return `take the comment "${found}" out of this invariant's fold, which shows its own sentence, "${expected}", alone; the entrypoint's own fold shows every invariant's comment`;
      case "annotation-view":
        return `show the code "${found}" as "${expected}" shows it, with every comment of another invariant taken out and this invariant's sentence kept`;
      case "annotation-ambiguous":
        return `link the code "${found}" to the file and lines it comes from, as its entrypoint's fold links them: several of that fold's blocks declare its name${expected ? ` (${expected})` : ""}, and its link names none of them, or more than one`;
      case "annotation-missing":
        return `write the invariant's sentence, "${expected}", word for word as the comment above the clause that states it in its formal spec or model${found ? `; the closest comment there reads "${found}"` : "; it has no comment"}`;
      case "annotation-unknown":
        return `the comment "${found}" says what a clause promises, so it reads as one of the plan's invariants word for word${expected ? `; the closest invariant reads "${expected}"` : ""}: write that invariant's sentence there, or start the comment with "Note:" when it promises nothing`;
      case "description":
        return `take "${found}" out of the formal group: it holds only links to lines and the code they link, with no description`;
      case "opening":
        return `open "**${found}**" with a link to its lines, then its code: the entrypoint's signature and whole contract, or the model`;
      case "elided":
        return "show the entrypoint's whole contract, every requires and ensures with its comments: no `...` inside it";
      case "other-function":
        return `open the formal spec with the contract on the entrypoint its heading names (${(entrypoints ?? []).map(name => `\`${name}\``).join(" or ")}), not on \`${found}\`; the helper contracts, spec functions and lemmas it uses come after`;
      case "no-contract":
        return `show the contract on \`${found}\`, or mark its code \`// proposed\` while it has none`;
      case "external-body":
        return `the proofs never check \`${found}\`: Verus assumes it works (\`external_body\` with a \`// TRUSTED:\` reason) and proves nothing of its body, so prove the entrypoint itself, or check the invariant with tests that run the code and keep its contract under "**${groupLabel("spec")}**"`;
      case "prose":
        return `label "${found}" **Note:** if a member wrote it, and keep it where they put it; if the plan wrote it, move its fact into an invariant's title, a Gherkin line or the Glossary: outside the Summary the plan holds headings, each entrypoint's Description, folds, tests, diagrams and \`Still open:\` lines, with no other prose of its own`;
      case "code":
        return `take out the code that starts "${found}": the only code is the formal spec or model, in the entrypoint's formal fold or under "**${groupLabel("spec")}**" or "**${groupLabel("model")}**" in an invariant's fold`;
      case "evidence":
        return "give the invariant its tests, as Gherkin whose tags say how each is checked";
      case "status":
        return `${!found ? "" : expected === "kind"
          ? `the scenario tagged ${found} carries no kind: tag it \`@test\`, or the kind of test that runs the code (\`@unit\`, \`@integration\`, \`@property\`, \`@differential\`, or a computer use test's tool); `
          : `the scenario tagged ${found} carries ${expected === "one" ? "two statuses" : "a status of the other kind"}: `}tag each test with one status: \`@test @proved\` or \`@test @planned\` against a formal spec, \`@test @checked\` or \`@test @planned\` against a formal model, \`@test @refuted\` for a test that states a wrong result, which the proof must show can't happen; a test that runs the code is \`@passed\`, \`@failed\` or \`@planned\``;
      case "test-in-spec":
        return `move the test \`${found}\` out of the formal group into a Gherkin scenario under "**${groupLabel("tests")}**", tagged with its evidence and its own name (\`@test @${refutedTest(found ?? "") ? "refuted" : "proved"} @${found}\`): a formal group holds the contracts and the spec they use, or the model`;
      case "test-name":
        return `tag the scenario "${found}" with the name of the test it shows, as one tag beside \`@test\` and its status, such as \`@test @proved @<the test's function name>\``;
      case "test-unknown":
        return `no file of the repository declares the test \`${found}\` this scenario names: tag the scenario with the test's own name, or \`@planned\` while the test is still to be written`;
      case "test-missing":
        return `show the test \`${found}\` (${expected}) as a Gherkin scenario under "**${groupLabel("tests")}**" in the invariant it checks, tagged with its evidence and its own name (\`@test @${refutedTest(found ?? "") ? "refuted" : "proved"} @${found}\`): every test of the unit is a scenario`;
      case "formal":
        return found === "stated"
          ? `show the code at \`${expected}\`, whose comment is this invariant's sentence, under "**${groupLabel("spec")}**" or "**${groupLabel("model")}**" in its fold: the proofs assume or prove what it states, and this invariant's tests check it; quote it exactly, with this invariant's comment alone`
          : found === "kind"
            ? `check a \`@proved\` test against a "**${groupLabel("spec")}**" and a \`@checked\` one against a "**${groupLabel("model")}**"`
            : `show the formal spec or model its \`@test\` tests are checked against, under "**${groupLabel("spec")}**" or "**${groupLabel("model")}**" in its fold`;
      case "storyboard":
        return "show the computer use test's steps as a Mermaid flow until it runs, then as its screenshots or screen recording";
      case "link-ref":
        return `link ${found} at the commit its lines come from, as a permalink such as https://github.com/<owner>/<repo>/blob/<commit>/<path>#L<a>-L<b>: a link without one opens at the repository's default branch, whose lines move on`;
      case "glossary":
        return `put the whole Glossary in one fold titled "${glossaryFoldTitle}"${found ? `, "${found}" included` : ""}, or link shared definitions with one [Glossary](../glossary.md) per line`;
      case "title":
        return `title the Glossary's fold exactly "${expected}" (\`<details><summary>${expected}</summary>\`); it is titled "${found}"`;
      case "glossary-opening":
        return `open the Glossary with "${glossaryOpening}"; it opens with "${found}"`;
      case "glossary-preamble":
        return `move "${found}" into a "##" subsection: the Glossary's opening line stands alone before its first subsection`;
      case "glossary-code":
        return `take out the code that starts "${found}": the Glossary holds terms in words. Keep the formal spec in the entrypoint and invariant folds`;
      case "glossary-section":
        return expected === "##"
          ? `write the Glossary's subsection "${found}" as a "##" heading`
          : `end the Glossary with "## ${glossaryClosing.join("\", \"## ")}", in that order, after its clusters of terms; it has ${found ? `"${found}"` : "none of them"}`;
      case "glossary-entry":
        return expected === "Relationships" || expected === "Flagged ambiguities"
          ? `write "${found}" as a list item under "## ${expected}"`
          : expected === "Trusted Computing Base"
            ? `write "${found}" as "**<piece>** *(assumed)*:", then the assumption in plain words and "→ [the contract it is assumed to keep](…)"`
            : `write "${found}" as "**<Term>**:" alone on its line, then one or two sentences on what it is, then "_Avoid_: <aliases>" if it has any`;
      default: {
        // Every kind has its own fix: a kind added without one fails to compile here.
        const unhandled: never = problem;
        return unhandled;
      }
    }
  };
  const count = problems.length === 1 ? "one place breaks" : `${problems.length} places break`;
  return [
    `In this plan, ${count} create-plan-artifact's shape:`,
    ...problems.map(problem => `- ${problem.at === "plan" ? "the plan" : sectionReference(problem.at)}: ${fix(problem)}.`),
    `create-plan-artifact's rule: after its title, the plan is "# ${summaryTitle}", in two labelled bullets, then "# ${entrypointsTitle}", a numbered "##" heading per entrypoint with its one-sentence "- **${descriptionLabel}:**", then its "### Formal Spec", "### Formal Model" and "### Invariants", one fold per invariant titled with its sentence, opening with its captioned diagram, holding its formal spec or model and its tests, one disclosure per scenario, then the folded "# ${glossaryTitle}". The only prose outside the Summary is each entrypoint's Description, the only code is the formal spec or model, inside the folds, and each link to code names its commit.`,
  ].join("\n");
}
