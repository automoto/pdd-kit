/**
 * The checks a plan passes before anyone approves it: every name its shown contracts call has a Glossary entry
 * (`contract-names.ts`); the plan has create-plan-artifact's shape, with no prose outside its Summary but each entrypoint's
 * Description, each entrypoint numbered with its own folds and its invariants' closed folds, each formal spec opening with its entrypoint's whole contract (`plan-shape.ts`); and, read in its repository, every
 * test of its unit is a scenario that names it (`plan-tests.ts`). The first two read each tool's source once, and a
 * language whose tool's source can't be read is named, never passed in silence; so are tests that couldn't be read.
 */

import {
  unexplainedContractNames, unexplainedNamesMessage, unreadMessage,
  type AnnotationReads, type UnexplainedName, type Unread,
} from "./contract-names.ts";
import { planShapeMessage, planShapeProblems, type ShapeProblem } from "./plan-shape.ts";
import { planTestProblems, type TestsCheck, type TestsPlace } from "./plan-tests.ts";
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

/** A plan's checks, reading each tool's source once; its tests only with a place to read them from. */
export async function checkPlan(text: string, signal?: AbortSignal, options: PlanCheckOptions = {}): Promise<PlanCheckResult> {
  // A plan saved on Windows reads as the same plan.
  const markdown = text.replace(/\r\n?/g, "\n");
  const reads: AnnotationReads = new Map();
  const names = await unexplainedContractNames(markdown, signal, reads);
  const shape = await planShapeProblems(markdown, signal, reads);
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
