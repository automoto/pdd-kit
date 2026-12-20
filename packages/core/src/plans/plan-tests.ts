/**
 * Whether a plan shows every test of its unit as a Gherkin scenario, and names only tests its repository declares.
 *
 * A `@test` scenario carries its test's own name as a tag (`@test @proved @spot_keeps_current_log`). The repository is
 * read for that name: a `@proved`, `@checked` or `@refuted` scenario names a test some file declares, since its check
 * ran on it, while a `@planned` one may name a test Build has still to write. The unit's tests files are the files that
 * declare a test a scenario names, and the files the plan's formal groups link. Every test in them has a scenario.
 *
 * A test is a function named as one (`spot_…`, `spotDistance`, or `refuted_…` for a claim the checker must refuse) or
 * one carrying a test's marker above it (`pdd_spot`, `pdd_refute`), as the backends' skills write them. A file of
 * refuted tests is one of the unit's tests files once a scenario names one of its tests. Rust, TypeScript, C# and C are read by ast_grep in their own grammars,
 * as `contract-names.ts` reads a plan's code; TLA+'s declarations line by line.
 *
 * An invariant that shows no formal group, checked by its tests alone, is looked for in the formal source too. A promise
 * comment that reads as its sentence, word for word, in any contract or model of the repository (the entrypoint's, a
 * helper's, a trusted piece's `external_body` one, a TLA+ assumption) states it, so its fold shows that code.
 * Where none does, a contract on a function its entrypoint's heading names that carries no promise comment at all is
 * asked about, since it may state the invariant unannotated.
 *
 * Known limits:
 * - a test is matched to a scenario by its name alone, so two units' tests of the same name are one test here;
 * - a TLA+ property in a SPOTs module counts as a test only when it is named or marked as one;
 * - the repository is read as its files are now: run the check on the commit the plan's links pin;
 * - the question looks for an entrypoint's contract in Rust, TypeScript, C# and C, never in a TLA+ model, and
 *   skips a contract whose tool's source can't be read, offline.
 */

import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, join, relative, resolve, sep } from "node:path";

import { containedWrites, type ContainedWrites } from "../backends/contained-writes.ts";
import { nodesOfKinds } from "../tools/ast-grep.ts";
import { pathFrom } from "../workflows/lib/repository-paths.ts";
import { annotated, type AnnotationReads, type Annotations, grammars, modelDeclarations, readAnnotations } from "./contract-names.ts";
import { ranTags, testMarkers, testName } from "./fold-shape.ts";
import { planTests, type ShapeProblem } from "./plan-shape.ts";
import {
  canState, commentSyntax, declaresName, firstPlace, holdsOne, hostedTail, isMarkedAbove, isMissingTest, isTestsFile, isUnknownTest, lastPart, nextPlace,
} from "./plan-test-rules.ts";
import { commentsOf, holds, isNote, sentence } from "./promise-comments.ts";
import { git } from "./repository-root.ts";

export { repositoryRoot } from "./repository-root.ts";

/** Where a plan's tests are read: its repository, and the folder its relative links start from. */
export interface TestsPlace {
  /** The repository's root, or nothing when the plan's file isn't in one and none was named. */
  repo?: string;
  /** The folder the plan's file is in, for a link written relative to it. */
  planDir?: string;
  planPath?: string;
}

export function inPlanTree(place?: TestsPlace): place is TestsPlace & { repo: string; planPath: string } {
  return place?.repo !== undefined && place.planPath !== undefined && pathFrom(place.repo, resolve(place.planPath)).startsWith("plans/");
}

/** What the plan's tests break, what to ask about them, and why they couldn't be read, when they couldn't. */
export interface TestsCheck {
  problems: ShapeProblem[];
  /** What a writer is asked, never refused: a contract with no invariant comments that may state an invariant. */
  questions?: string[];
  unread?: string;
}

/** The language each file a test may be in is read as, by its extension. */
const languages: Record<string, string> = {
  ".rs": "rust", ".ts": "typescript", ".tsx": "typescript",
  ".cs": "csharp", ".c": "c", ".h": "c", ".go": "go", ".gobra": "gobra", ".tla": "tla",
};

/** The folders a repository's own tests are never in, when it isn't a git repository whose ignore rules say so. */
const skipped = new Set(["node_modules", "target", "dist", "build", "out"]);

/** A file larger than this is generated or data, never a file of tests. */
const largest = 4 * 1024 * 1024;

/**
 * The repository's files, relative to its root with `/`: the ones git tracks or would, else every file in it, listed
 * through `files`, the repository's folder handles, and never through a link.
 */
async function repositoryFiles(repo: string, files: ContainedWrites, signal: AbortSignal): Promise<string[]> {
  try {
    const stdout = await git(["-C", repo, "ls-files", "-z", "--cached", "--others", "--exclude-standard"], { maxBuffer: 1 << 28, signal });
    return stdout.split("\0").filter(Boolean);
  } catch (error) {
    if (signal.aborted) throw error;
  }
  const found: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await files.list(join(repo, dir)) ?? []) {
      if (entry.name.startsWith(".") || skipped.has(entry.name)) continue;
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.kind === "folder") await walk(path);
      else if (entry.kind === "file") found.push(path);
    }
  };
  await walk("");
  return found;
}

/** The comment and attribute syntax read above a declaration, in every language a test may be in. */
const syntax = commentSyntax();

/** The markers a test may carry above it, and the statuses of a scenario whose check ran. */
const markers = [...testMarkers];
const ran = [...ranTags];

/** Whether the comment and attribute lines right above the declaration on 1-based line `line` carry a test's marker. */
const markedAbove = (trimmed: string[], line: number) => isMarkedAbove(trimmed, line - 1, markers, syntax);

/** A declaration of a file: its name, the 1-based line it starts on, whether it is a test, and its code. */
interface Declaration {
  name: string;
  line: number;
  test: boolean;
  /** The declaration as written, with the comment and attribute lines right above it; none for a model's. */
  text?: string;
  language: string;
}

/** The comment and attribute lines right above a declaration, where some tools write its contract. */
function linesAbove(lines: readonly string[], line: number): string[] {
  let at = line - 1;
  /** How many parentheses the lines read so far close that a line above them opens, as a clause over several lines. */
  let depth = 0;
  let inBlock = false;
  const count = (text: string, mark: string) => text.split(mark).length - 1;
  while (at > 0) {
    const text = lines[at - 1]!.trim();
    if (inBlock) inBlock = !text.includes("/*");
    else if (text.endsWith("*/") && !text.startsWith("/*")) inBlock = true;
    else if (depth > 0 || count(text, ")") > count(text, "(")) depth += count(text, ")") - count(text, "(");
    // A line comment, an attribute, a one-line block comment, or a clause macro such as PAL's `_requires(…)`.
    else if (!/^(?:\/\/|#!?\[|\[|\/\*.*\*\/$|_[A-Za-z]\w*\s*\()/.test(text)) break;
    at--;
  }
  return lines.slice(at, line - 1);
}

/**
 * The lines a declaration takes from the line it starts on: the whole match, and in C, where a declarator's match is
 * its name and parameters, on to the `;` or `{` that ends it, past the clauses PAL writes after the declarator.
 */
function linesOf(lines: readonly string[], line: number, matched: string, language: string): string[] {
  if (language !== "c") return [matched];
  let last = line - 1 + matched.split("\n").length - 1;
  while (last < lines.length - 1 && !/[;{]/.test(lines[last]!)) last++;
  return lines.slice(line - 1, last + 1);
}

/** The declarations each file makes, read in its own language; files of one grammar are read by ast_grep together. */
async function declarationsOf(repo: string, files: ReadonlyMap<string, string>, signal: AbortSignal): Promise<Map<string, Declaration[]>> {
  const declared = new Map<string, Declaration[]>();
  const byGrammar = new Map<string, string[]>();
  for (const [file, text] of files) {
    const language = languages[extname(file)]!;
    const grammar = grammars[language];
    if (grammar) byGrammar.set(language, [...byGrammar.get(language) ?? [], file]);
    else {
      const trimmed = text.split("\n").map(line => line.trim());
      declared.set(file, modelDeclarations(text, language).map(({ name, line }) =>
        ({ name, line, test: testName(lastPart(name)) || markedAbove(trimmed, line), language })));
    }
  }
  // The native search reports each file by its real path, so files are named from where the repository really is.
  const realRepo = await realpath(repo);
  // Each file's lines, as written and trimmed, split once for all its declarations.
  const split = new Map<string, { lines: string[]; trimmed: string[] }>();
  const linesIn = (file: string) => {
    let found = split.get(file);
    if (!found) {
      const lines = files.get(file)?.split("\n") ?? [];
      found = { lines, trimmed: lines.map(line => line.trim()) };
      split.set(file, found);
    }
    return found;
  };
  for (const [language, paths] of byGrammar) {
    const grammar = grammars[language]!;
    const { matches } = await nodesOfKinds(grammar.declarations, grammar.fields, paths.map(path => join(repo, path)), signal);
    for (const match of matches) {
      const name = grammar.declared(match);
      if (name === undefined) continue;
      const file = relative(realRepo, match.path).split(sep).join("/");
      const { lines, trimmed } = linesIn(file);
      const found = declared.get(file) ?? [];
      found.push({
        name, line: match.startLine, test: testName(name) || markedAbove(trimmed, match.startLine), language,
        text: [...linesAbove(lines, match.startLine), ...linesOf(lines, match.startLine, match.text, language)].join("\n"),
      });
      declared.set(file, found);
    }
  }
  return declared;
}

/**
 * The repository file a formal group's link names: the path after a GitHub link's `blob/<ref>/`, whatever slashes its ref
 * holds, or a relative link from the plan's folder or the repository's root.
 */
function linkedFile(target: string, place: Required<Pick<TestsPlace, "repo">> & TestsPlace, known: Set<string>): string | undefined {
  if (URL.canParse(target)) {
    const parsed = new URL(target);
    const azureDevOps = /(?:^|\.)dev\.azure\.com$/i.test(parsed.hostname) || /\.visualstudio\.com$/i.test(parsed.hostname);
    if (azureDevOps && parsed.pathname.includes("/_git/")) {
      const adoPath = parsed.searchParams.get("path")?.replace(/^\/+/, "");
      return adoPath && known.has(adoPath) ? adoPath : undefined;
    }
  }
  const hosted = /^https?:\/\/[^/\s]+\/(?:[^\s]*?\/)?(?:-\/)?(?:blob|src|tree|raw)\/(.+?)(?:[?#].*)?$/.exec(target);
  if (hosted) {
    const parts = decodeURIComponent(hosted[1]!).split("/");
    const at = hostedTail(parts, known);
    return at === 0 ? undefined : parts.slice(at).join("/");
  }
  if (/^[a-z]+:/i.test(target)) return undefined;
  const starts = [...place.planDir ? [place.planDir] : [], place.repo];
  for (const start of starts) {
    const path = relative(place.repo, resolve(start, decodeURIComponent(target))).split(sep).join("/");
    if (known.has(path)) return path;
  }
  return undefined;
}

/**
 * The repository's files that `links` name, each resolved as plan check resolves a plan's links: from the plan's folder
 * or the repository's top, or by a hosted link's path, as a file the repository has. Report the first unresolved link
 * rather than dropping a proof obligation. Undefined when the repository's files can't be listed.
 */
export async function linkedFiles(links: readonly string[], place: Required<Pick<TestsPlace, "repo">> & TestsPlace, signal?: AbortSignal): Promise<string[] | { missing: string } | undefined> {
  const result = await resolveFileLinks(links, place, signal);
  return result?.missing === undefined ? result?.paths : { missing: result.missing };
}

export async function resolveFileLinks(links: readonly string[], place: Required<Pick<TestsPlace, "repo">> & TestsPlace, signal: AbortSignal = new AbortController().signal): Promise<{ paths: string[]; missing?: string } | undefined> {
  if (links.length === 0) return { paths: [] };
  let files: ContainedWrites;
  try {
    files = await containedWrites(place.repo);
  } catch {
    return undefined;
  }
  try {
    const known = new Set(await repositoryFiles(place.repo, files, signal));
    const linked = new Set<string>();
    let missing: string | undefined;
    for (const target of new Set(links)) {
      let file: string | undefined;
      try {
        file = linkedFile(target, place, known);
      } catch (error) {
        if (!(error instanceof URIError)) throw error;
      }
      if (file === undefined) missing ??= target;
      else linked.add(file);
    }
    return { paths: [...linked], ...missing === undefined ? {} : { missing } };
  } catch (error) {
    if (signal.aborted) throw error;
    return undefined;
  } finally {
    files.close();
  }
}

/**
 * Where the plan's tests break the rule: a scenario whose check ran naming a test no file declares, and a test of the
 * unit's tests files that no scenario names. Without a repository, a plan that names tests or links code is unread.
 */
export async function planTestProblems(
  markdown: string,
  place: TestsPlace,
  signal: AbortSignal = new AbortController().signal,
): Promise<TestsCheck> {
  const { scenarios, links, bare } = planTests(markdown);
  if (!scenarios.length && !links.length && !bare.length) return { problems: [] };
  if (place.repo === undefined) {
    return { problems: [], unread: "the plan's file isn't in a git repository, and no repository was named: name it with --repo <dir>" };
  }
  const repo = place.repo;
  // The repository's files are read through folder handles bound at its top (or, outside git, at the folder above it,
  // so its own folder can be listed), so a file it commits as a link, or one swapped in while the check reads, is never
  // read as one of its own.
  let files: ContainedWrites;
  try {
    files = await containedWrites(repo);
  } catch (error) {
    return { problems: [], unread: `its repository ${repo} couldn't be read (${error instanceof Error ? error.message : String(error)})` };
  }
  try {
    return await testProblemsIn(repo, files, { scenarios, links, bare }, place, signal);
  } finally {
    files.close();
  }
}

async function otherScenarios(place: TestsPlace, files: ContainedWrites, known: Set<string>, linked: Set<string>, missing: Set<string>, signal: AbortSignal) {
  const covered: string[] = [];
  if (!inPlanTree(place) || !missing.size) return [];
  const current = pathFrom(place.repo, place.planPath);
  for (const path of known) {
    if (path === current || !path.startsWith("plans/") || !path.endsWith(".md") || path.endsWith("/__plan__.md")) continue;
    signal.throwIfAborted();
    const markdown = await files.read(join(place.repo, path)).then(found => found?.text.replace(/\r\n?/g, "\n"), () => undefined);
    if (!markdown || !holdsOne(markdown, [...missing])) continue;
    const peer = planTests(markdown, { operationOnly: true });
    const peerPlace = { repo: place.repo, planDir: dirname(join(place.repo, path)) };
    if (dirname(path) !== dirname(current) && !peer.links.some(target => linked.has(linkedFile(target, peerPlace, known) ?? ""))) continue;
    for (const { names } of peer.scenarios) {
      if (names.length === 1 && missing.delete(names[0]!)) covered.push(names[0]!);
    }
    if (!missing.size) break;
  }
  return covered;
}

/** {@link planTestProblems} on the repository `repo`, whose files are read through `files`. */
async function testProblemsIn(repo: string, files: ContainedWrites, tests: ReturnType<typeof planTests>, place: TestsPlace, signal: AbortSignal): Promise<TestsCheck> {
  const { scenarios, links, bare } = tests;
  let all: string[];
  try {
    all = await repositoryFiles(repo, files, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    return { problems: [], unread: `its repository ${repo} couldn't be read (${error instanceof Error ? error.message : String(error)})` };
  }
  const known = new Set(all);
  const named = new Set(scenarios.flatMap(({ names }) => names.length === 1 ? names : []));
  const entrypoints = new Set(bare.flatMap(({ names }) => names));
  const linked = new Set(links.flatMap(target => linkedFile(target, { ...place, repo }, known) ?? []));
  // Only the files that mention a name a scenario gives, and the linked ones, are read for their declarations.
  const mentioned = [...named, ...entrypoints];
  const read = new Map<string, string>();
  const texts = new Map<string, string>();
  for (const file of all) {
    if (!languages[extname(file)]) continue;
    // A file it can't read through the handles, a link included, is none of the repository's tests.
    const text = await files.read(join(repo, file)).then(found => found?.text, () => undefined);
    if (text === undefined || text.length > largest) continue;
    texts.set(file, text);
    if (linked.has(file) || holdsOne(text, mentioned)) read.set(file, text);
  }
  const declared = await declarationsOf(repo, read, signal);
  const byFile = [...declared].map(([file, declarations]) => ({ file, names: declarations.map(({ name }) => name) }));
  const declaredNames = byFile.map(({ names }) => names);
  const scenarioTests = [...named];
  const problems: ShapeProblem[] = [];
  for (const { at, tags, names } of scenarios) {
    if (isUnknownTest(tags, ran, names, declaredNames)) problems.push({ at, problem: "test-unknown", found: names[0]! });
  }
  const unit = new Set(linked);
  if (inPlanTree(place)) {
    for (const name of scenarioTests) {
      const owners = byFile.filter(({ names }) => declaresName(names, name));
      if (owners.length === 1) unit.add(owners[0]!.file);
    }
  }
  const unitNames = [...declared].filter(([file]) => unit.has(file))
    .flatMap(([, declarations]) => declarations.filter(({ test }) => test).map(({ name }) => name));
  const testsFiles = byFile.filter(({ file, names }) => isTestsFile(unit.has(file), names, scenarioTests, unitNames))
    .map(({ file }) => file).sort();
  const missing = testsFiles.flatMap(file => declared.get(file)!.flatMap(({ name, line, test }) =>
    isMissingTest(test, name, lastPart(name), scenarioTests) ? [{ file, name, line }] : []));
  const elsewhere = await otherScenarios(place, files, known, linked, new Set(missing.flatMap(({ name }) => [name, lastPart(name)])), signal);
  for (const { file, name, line } of missing) {
    if (isMissingTest(true, name, lastPart(name), elsewhere)) {
      problems.push({ at: "plan", problem: "test-missing", found: name, expected: `${file}:${line}` });
    }
  }
  // An invariant its tests alone check, whose sentence a contract or a model in the repository states, shows that code.
  const stated = statedIn(bare, texts);
  for (const { at } of bare) {
    const where = stated.get(at);
    if (where !== undefined) problems.push({ at, problem: "formal", found: "stated", expected: where });
  }
  const questions = await unannotatedContracts(bare.filter(({ at }) => !stated.has(at)), declared, signal);
  return { problems, ...questions.length ? { questions } : {} };
}

/** Where a promise comment of the repository's code reads as each invariant's sentence: its file and 1-based line. */
function statedIn(bare: readonly { at: string }[], texts: ReadonlyMap<string, string>): Map<string, string> {
  const stated = new Map<string, string>();
  // A file is read for its comments only when it holds the longest word of a sentence still looked for.
  const longest = (title: string) => (title.match(/[\p{L}\p{N}']+/gu) ?? []).reduce((a, b) => b.length > a.length ? b : a, "");
  for (const [file, text] of [...texts].sort(([a], [b]) => a < b ? -1 : 1)) {
    // In either case, as a comment may open its sentence in lower case.
    const lower = text.toLowerCase();
    const wanted = bare.filter(({ at }) => !stated.has(at) && sentence(at) && lower.includes(longest(at).toLowerCase()));
    if (!wanted.length) continue;
    const language = languages[extname(file)]!;
    const model = !grammars[language];
    for (const comment of commentsOf(text, language)) {
      // A model marks no promise of its own: there, any comment that reads as the sentence states it.
      if (!canState(model, comment.promise, isNote(comment))) continue;
      for (const { at } of wanted) if (!stated.has(at) && holds(comment.lines, at)) stated.set(at, `${file}:${comment.at[0]! + 1}`);
    }
  }
  return stated;
}

/**
 * What to ask of each invariant its tests alone check, whose entrypoint's function the repository declares with a
 * contract that carries no promise comment: whether that contract states the invariant.
 */
async function unannotatedContracts(
  bare: readonly { at: string; names: string[] }[],
  declared: ReadonlyMap<string, Declaration[]>,
  signal: AbortSignal,
): Promise<string[]> {
  if (!bare.length) return [];
  const directory = await mkdtemp(join(tmpdir(), "pdd-kit-contracts-"));
  const annotations: Annotations = {};
  const reads: AnnotationReads = new Map();
  const contracted = new Map<string, string>();
  try {
    let files = 0;
    const clauseFile = (extension: string) => join(directory, `clause-${files++}.${extension}`);
    const names = new Set(bare.flatMap(({ names }) => names));
    for (const [file, declarations] of [...declared].sort(([a], [b]) => a < b ? -1 : 1)) {
      for (const { name, line, test, text, language } of declarations) {
        const short = lastPart(name);
        const grammar = grammars[language];
        // A name some declaration already annotates needs no question, wherever else it is declared, as in a probe.
        if (test || text === undefined || !grammar || contracted.get(short) === "" || !names.has(short)) continue;
        const tool = annotated.get(grammar);
        if (tool) {
          try {
            Object.assign(annotations, { [tool]: await readAnnotations(tool, signal, reads) });
          } catch (error) {
            if (signal.aborted) throw error;
            continue;
          }
        }
        const code = clauseFile(grammar.extension);
        await writeFile(code, text);
        const read = grammar.prepare ? await grammar.prepare(code, text, signal) : text;
        if (read !== text) await writeFile(code, read);
        if (!await grammar.contract({ file: code, text: read, annotations, signal, clauseFile })) continue;
        // A contract whose promises are annotated states the invariants its comments name, and this one is none of them.
        const annotatedPromise = commentsOf(text, language).some(comment => canState(false, comment.promise, isNote(comment)));
        contracted.set(short, nextPlace(contracted.has(short), contracted.get(short) ?? "", annotatedPromise, `${file}:${line}`));
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  return bare.flatMap(({ at, names }) => {
    const where = firstPlace(names.map(name => contracted.get(name) ?? ""));
    return where ? [`"${at}": \`${where}\` has a contract with no invariant comments; does it state this invariant? If it does, write the invariant's sentence above the clause that states it, and show the contract in this invariant's fold.`] : [];
  });
}
