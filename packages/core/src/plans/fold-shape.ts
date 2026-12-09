/**
 * The words a plan's shape is made of, which the skill teaches, `plan check` enforces and the skills name. A plan
 * calls the concrete examples the checker proves from the spec alone, pdd-kit's SPOTs, tests.
 */

/** The plan's sections, in order: its Summary's bullets, its entrypoints with their Descriptions and invariants, and its folded Glossary. */
export const summaryTitle = "Summary";
export const entrypointsTitle = "Entrypoints";
export const glossaryTitle = "Glossary";

/**
 * The Summary's bullets, in order, each opening with its label in bold: what the code does, and its entrypoints, one a
 * bullet under it: its heading's text after the number, a colon, and its Description word for word. What the proofs
 * assume is the Glossary's Trusted Computing Base, and how each invariant is checked is its fold's.
 */
export const summaryLabels: readonly string[] = ["What it does", "Entrypoints"];

/** The bullets an older plan's Summary had besides those two, which the plan check names wherever they stand there. */
export const olderSummaryLabels: readonly string[] = ["What it promises", "How it's checked", "What the proofs assume"];

/** The Summary's bullets that hold a bullet per item under them: the entrypoints. */
export const summaryLists: readonly string[] = ["Entrypoints"];

/**
 * The bullet right under each entrypoint's numbered heading, before its subsections: `- **Description:** <one
 * sentence>`, what the entrypoint does for its caller, which the Summary's Entrypoints bullet repeats word for word.
 */
export const descriptionLabel = "Description";

/**
 * An invariant is one fold under its entrypoint's `### Invariants`, a `<details>` whose `<summary>` is the invariant as
 * one plain sentence, of at most this many characters.
 */
export const invariantTitleLimit = 200;

/**
 * The bold labels that open the groups inside an invariant's fold, in order: the formal spec it is checked in place
 * against and the formal model it is checked through, as they apply, then its tests. A group's label is a paragraph
 * of its own.
 */
export const groupLabel = (kind: "tests" | "spec" | "model", count = 1) =>
  kind === "tests" ? "Tests" : `Formal ${kind}${count > 1 ? "s" : ""}`;

/** The group a paragraph opens, when it is a group's bold label: `**Tests**`, `**Formal spec**`, `**Formal models**`. */
export function groupOf(paragraph: string): { kind: "tests" | "spec" | "model"; label: string } | undefined {
  const label = /^\*\*([^*]+?):?\*\*:?$/.exec(paragraph.trim())?.[1]?.trim();
  if (label === "Tests") return { kind: "tests", label };
  if (label === "Formal spec" || label === "Formal specs") return { kind: "spec", label };
  if (label === "Formal model" || label === "Formal models") return { kind: "model", label };
  return undefined;
}

/**
 * The shape plans had before December 2026, which `plan check` names so a writer converts it: a `#### Invariant: …`
 * heading per invariant, its tests in a "See tests" fold and each formal check in a "See the formal spec" or "See the
 * formal model" fold.
 */
export const olderShape = {
  invariantLabel: "Invariant:",
  titles: ["See tests", "See the formal spec", "See the formal specs", "See the formal model", "See the formal models"],
} as const;

/** The title of the fold the Glossary sits in, which a reader opens to look a term up. */
export const glossaryFoldTitle = "Glossary";

/** The Glossary's first line, the owner's own words. */
export const glossaryOpening = "Shared vocabulary for humans and agents.";

/** The Glossary's last three subsections, in order, after its clusters of terms. */
export const glossaryClosing: readonly string[] = ["Relationships", "Flagged ambiguities", "Trusted Computing Base"];

/** The Gherkin tag of a test checked against a formal spec or a formal model, beside its status. */
export const testTag = "test";

/**
 * The Gherkin tags that name a status: a formal spec's test is `@proved` or `@planned`, a formal model's `@checked` or
 * `@planned`, a claim the checker must refuse `@refuted` once it did, and an empirical test `@planned`, `@passed` or
 * `@failed`.
 */
export const statusTags: readonly string[] = ["proved", "checked", "refuted", "planned", "passed", "failed"];

/** The statuses of a test whose check ran, so the test it names is in the repository. */
export const ranTags: readonly string[] = ["proved", "checked", "refuted"];

/** The Gherkin tags that say what kind of empirical test a scenario is, beside its status. */
export const empiricalTags: readonly string[] = ["unit", "integration", "property", "differential"];

/**
 * A test's name as the backends write one: `spot_` then the rest (`spot_keeps_current_log`), or `spot` then a capital or
 * a digit (`spotDistance`, `SpotWriteRead`); and a claim the checker must refuse, `refuted_` then the rest
 * (`refuted_customer_runs_sql`). A test may instead carry one of the markers below in the comment or attribute above it.
 */
export const testName = /^(?:[Ss]pot(?:_|[A-Z0-9])|refuted_)/;

/**
 * The markers the backends' skills write above a test: `pdd_spot` in the comment of a test the checker proves
 * (`/// pdd_spot: …`), and `pdd_refute` in the attribute of one it must refuse (`#[cfg(pdd_refute = "…")]`).
 */
export const testMarkers: readonly string[] = ["pdd_spot", "pdd_refute"];

/** Whether a test's name is a claim the checker must refuse, whose scenario is tagged `@refuted`. */
export const refutedTest = (name: string) => /^refuted_/.test(name);

/** The Gherkin tags of a test that drives a browser, a desktop app or a terminal, which shows its storyboard. */
export const computerUseTags: readonly string[] = ["agent-browser", "agent-desktop", "herdr", "tmux"];

/** How a message names a heading: by its § number when it has one, as `§2.1.1 Entrypoint: …`, else in quotes. */
export const sectionReference = (title: string) => /^\d/.test(title) ? `§${title}` : `"${title}"`;
