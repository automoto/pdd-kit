/**
 * The checks a plan passes before anyone approves it: every name its shown contracts call has a Glossary entry
 * (`contract-names.ts`); the plan has create-plan-artifact's shape, with no prose outside its Summary but each entrypoint's
 * Description, each entrypoint numbered with its own folds and its invariants' closed folds, each formal spec opening with its entrypoint's whole contract (`plan-shape.ts`); and, read in its repository, every
 * test of its unit is a scenario that names it (`plan-tests.ts`). The first two read each tool's source once, and a
 * language whose tool's source can't be read is named, never passed in silence; so are tests that couldn't be read.
 */

import { dirname, resolve } from "node:path";

import { containedFolder, type ContainedWrites } from "../backends/contained-writes.ts";
import { pathFrom } from "../workflows/lib/repository-paths.ts";
import {
  planBlocks, unexplainedContractNames, unexplainedNamesMessage, unreadMessage,
  type AnnotationReads, type UnexplainedName, type Unread,
} from "./contract-names.ts";
import { planShapeMessage, planShapeProblems, type ShapeProblem } from "./plan-shape.ts";
import { inPlanTree, planTestProblems, type TestsCheck, type TestsPlace } from "./plan-tests.ts";
import { mergeUnread, planVerdict } from "./plan-verdict-rules.ts";

/** How a plan is checked: with `tests`, in the repository its tests are read from. */
export interface PlanCheckOptions {
  tests?: TestsPlace;
}

export interface PlanCheckResult {
  /** The spec functions the plan's shown contracts call that its Glossary doesn't explain. */
  misses: UnexplainedName[];
  /** Where the plan breaks create-plan-artifact's shape. */
  shape: ShapeProblem[];
  /** The contracts it couldn't read, of a language whose tool's source it couldn't read. */
  unread: Unread[];
  /** Why the tests the plan's scenarios name couldn't be read, when they couldn't. */
  untested?: string;
  /** What the writer is asked and never refused for: a contract with no invariant comments that may state one. */
  questions?: string[];
}

function splitGlossary(markdown: string) {
  const heading = planBlocks(markdown).find(block => block.kind === "heading" && block.level === 1 && block.title === "Glossary");
  if (heading?.kind !== "heading") return;
  const lines = markdown.split("\n");
  const start = heading.lineIndex + 1;
  return { throughHeading: lines.slice(0, start).join("\n"), body: lines.slice(start).join("\n").trim() };
}

async function glossaryFold(files: ContainedWrites, repo: string, planPath: string, target: string): Promise<string | undefined> {
  const name = decodeURIComponent(target);
  if (!/^(?:\.\.\/)*(?:\.\/)?[^/\\:?#]+\.md$/.test(name)) return;
  const file = resolve(dirname(planPath), name);
  if (!pathFrom(repo, file).startsWith("plans/")) return;
  const text = (await files.read(file))?.text.replace(/\r\n?/g, "\n");
  if (!text) return;
  const body = splitGlossary(text)?.body;
  if (!body) return;
  const blocks = planBlocks(body);
  if (blocks[0]?.kind !== "fold" || blocks.at(-1)?.kind !== "foldEnd" || blocks.filter(block => block.kind === "fold").length !== 1) return;
  return body;
}

async function operationPlan(markdown: string, place?: TestsPlace) {
  if (!inPlanTree(place)) return { markdown };
  const glossary = splitGlossary(markdown);
  if (!glossary?.body.startsWith("[Glossary](")) return { markdown, glossaryCount: 1 };
  const folds: string[] = [];
  const files = await containedFolder(place.repo);
  try {
    for (const line of glossary.body.split("\n").map(line => line.trim()).filter(Boolean)) {
      const target = /^\[Glossary\]\(([^()]+)\)$/.exec(line)?.[1];
      const fold = target && await glossaryFold(files, place.repo, place.planPath, target).catch(() => undefined);
      if (!fold) return { markdown, badLink: target ?? line };
      folds.push(fold);
    }
  } finally {
    files.close();
  }
  return { markdown: `${glossary.throughHeading}\n\n${folds.join("\n\n")}`, glossaryCount: folds.length };
}

/** A plan's checks, reading each tool's source once; its tests only with a place to read them from. */
export async function checkPlan(text: string, signal?: AbortSignal, options: PlanCheckOptions = {}): Promise<PlanCheckResult> {
  // A plan saved on Windows reads as the same plan.
  const { markdown, badLink, glossaryCount } = await operationPlan(text.replace(/\r\n?/g, "\n"), options.tests);
  if (badLink) return { misses: [], unread: [], shape: [{ at: "Glossary", problem: "glossary-link", found: badLink }] };
  const reads: AnnotationReads = new Map();
  const names = await unexplainedContractNames(markdown, signal, reads);
  const shape = await planShapeProblems(markdown, signal, reads, glossaryCount === undefined ? undefined : { glossaryCount });
  const unread = mergeUnread(names.unread, shape.unread);
  const tests: TestsCheck = options.tests ? await planTestProblems(markdown, options.tests, signal) : { problems: [] };
  return {
    misses: names.misses, shape: [...shape.problems, ...tests.problems], unread,
    ...tests.unread === undefined ? {} : { untested: tests.unread },
    ...tests.questions?.length ? { questions: tests.questions } : {},
  };
}

/** Whether a plan fails a check, as opposed to leaving some contracts unread. */
export const planFails = (check: PlanCheckResult) =>
  planVerdict(check.misses.length, check.shape.length, check.unread.length, check.untested === undefined) === "fails";

/** What a plan's writer is told to fix, then what wasn't read. */
export function planCheckMessage(check: PlanCheckResult): string {
  return [
    ...check.shape.length ? [planShapeMessage(check.shape)] : [],
    ...check.misses.length ? [unexplainedNamesMessage({ misses: check.misses, unread: [] })] : [],
    ...check.unread.length ? [unreadMessage(check.unread)] : [],
    ...check.untested === undefined ? [] : [`pdd-kit couldn't check the tests the plan's scenarios name: ${check.untested}.`],
    ...check.questions?.length ? [questionsMessage(check.questions)] : [],
  ].join("\n");
}

/** What a writer is asked of the plan, which never keeps it from passing. */
export const questionsMessage = (questions: readonly string[]) =>
  [`Check ${questions.length === 1 ? "this" : `these ${questions.length}`} before building:`, ...questions.map(question => `- ${question}`)].join("\n");
