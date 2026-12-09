import { languageKey, normalizeLanguage } from "../workflows/lib/divergence-probes.ts";
import { registry } from "./registry.ts";
import { subjectRule, unitSubjectOf } from "./registry-rules.ts";
import { afterAnswer, firstRoute, languageApplies, type Route } from "./route-rules.ts";
import type { BackendId, BackendSettings, ProofBackend, Resolution, Support, Unit } from "./types.ts";

/** A backend the plan itself named refusing a unit: why, and the fallback the backend names. */
export type PlanChoiceRefusal = { backend: BackendId; reasons: readonly string[]; fallback?: BackendId };

/** Why a unit has no backend to report: an explicit choice a backend refuses, or a choice no registered backend can carry out. `pdd-kit tool backend` says it. */
export class BackendResolutionStop extends Error {
  override readonly name = "BackendResolutionStop";
  readonly unit: string;
  readonly planChoiceRefusal: PlanChoiceRefusal | undefined;
  constructor(unit: string, message: string, planChoiceRefusal?: PlanChoiceRefusal) {
    super(message);
    this.unit = unit;
    this.planChoiceRefusal = planChoiceRefusal;
  }
}

type Choice = {
  /** The rule's route for the unit: the rule that chose its backend, and the model its subject names. */
  route: Route;
  backend: ProofBackend;
  chosenBy: "plan-override" | "project-setting" | "unit-subject" | "language-default";
  why: string;
};

/** The language key a unit's language name resolves to, so `C#`, `cs` and `csharp` all mean `csharp`. */
export const languageOf = (name: string) => normalizeLanguage(name) ?? languageKey(name);

/** A file as a path: without the line range (`src/a.c:18-27`) or anchor (`src/a.c#L18-L27`) an agent may write after it. */
export const pathOfFile = (file: string) => file.trim().replace(/(?::\d+(?:[-:]\d+)*|#L\d+(?:-L?\d+)?)$/, "");

/** Whether a path is a test by the usual conventions: under a test, tests or __tests__ directory, or named test_*, *_test.*, *.test.* or *.spec.*. A directory named spec is formal source, not a test. */
export const isTestFile = (path: string) => {
  const parts = pathOfFile(path).split("/");
  return parts.slice(0, -1).some(part => ["test", "tests", "__tests__"].includes(part)) || /^test_|_test\.[^.]+$|\.(?:test|spec)\.[^.]+$/.test(parts.at(-1) ?? "");
};

/**
 * A unit's source as backends read it, `<path>::<symbol>`, whose path they open. A plan may write a line range
 * on the path (`src/a.ts:3-9::f`), or a phrase that names one of the unit's files (`f in src/a.ts:3-9`), which is its path.
 */
const sourceOf = (source: string, files: readonly string[]): string => {
  const [path = "", ...symbol] = source.split("::");
  if (symbol.length) return [pathOfFile(path), ...symbol].join("::");
  const bare = pathOfFile(source);
  return files.map(pathOfFile).find(file => source.includes(file)) ?? bare;
};

/**
 * A scoped unit as the backends take it: a plain object, its language the key they use, its files bare paths and its
 * source `<path>::<symbol>`. A plan writes all three in free text, so `Rust (edition 2021)`, `src/lib.rs:3-27`
 * and `sort in src/lib.rs:3-27` must still name rust and src/lib.rs. The tests a plan lists beside a unit are evidence
 * for it, not part of it, so they are left out of `files` (unless the unit's own source or all its files are tests): a
 * backend that parses every file of a unit, as LemmaScript's closure check does, must not be refused by its test runner.
 * Its subject, when it names one, is kept as the backends take it; a unit with none, or with a word that names none, has none.
 */
export const asUnit = (unit: { name: string; language: string; source: string; files: readonly string[]; subject?: string; spots?: readonly string[] }): Unit => {
  const source = sourceOf(unit.source, unit.files);
  const spots = [...new Set((unit.spots ?? []).map(pathOfFile))];
  const files = [...new Set(unit.files.map(pathOfFile))].filter(file => !spots.includes(file));
  const code = files.filter(file => !isTestFile(file) || file === source.split("::")[0]);
  const subject = unitSubjectOf(unit.subject);
  return { name: unit.name, language: languageOf(unit.language), source, files: code.length ? code : files, ...subject === undefined ? {} : { subject }, ...spots.length ? { spots } : {} };
};

const pathOf = (source: string) => source.split("::")[0] ?? source;
const withoutTrailingSlash = (path: string) => path.replace(/\/+$/, "");

/**
 * The project setting for a unit: a key equal to its name, its source, its source's path or one of its files, in that
 * order; otherwise the longest key that is a directory holding its source's path or one of its files.
 */
export function unitSetting(unit: Unit, units: Readonly<Record<string, BackendId>>): { key: string; backend: BackendId } | undefined {
  const path = pathOf(unit.source);
  const exact = [unit.name, unit.source, path, ...unit.files].find(key => Object.hasOwn(units, key));
  if (exact !== undefined) return { key: exact, backend: units[exact]! };
  const directory = Object.keys(units)
    .filter(key => withoutTrailingSlash(key) !== "" && [path, ...unit.files].some(file => file.startsWith(`${withoutTrailingSlash(key)}/`)))
    .sort((left, right) => withoutTrailingSlash(right).length - withoutTrailingSlash(left).length)[0];
  return directory === undefined ? undefined : { key: directory, backend: units[directory]! };
}

/**
 * The backend id a plan names for a unit, from what `intent` wrote: the id alone, or a registered id followed by prose
 * (`lemmascript (named in the earlier plan's backends.json)`), as a model sometimes writes it. Empty for none. Text that
 * names no registered id is kept whole, so resolution still refuses an unknown backend by name. Text that mixes backends or
 * leads with something else (`tla (async) + lemmascript for one helper`) names no single choice, so the registry
 * chooses, with its fallbacks.
 */
export function namedBackend(text: string, backends: readonly Pick<ProofBackend, "id">[]): BackendId | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return undefined;
  const words = trimmed.toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean);
  const named = backends.filter(backend => words.includes(backend.id)).map(backend => backend.id);
  if (named.length === 0) return trimmed;
  return named.length === 1 && words[0] === named[0] ? named[0] : undefined;
}

/** The backend a language gets when nothing overrides it: the one that claims it. */
export const defaultBackend = (language: string, backends: readonly ProofBackend[]) => backends.find(backend => backend.languages.includes(language));

function registered(unit: Unit, id: BackendId, backends: readonly ProofBackend[], named: string): ProofBackend {
  const backend = backends.find(candidate => candidate.id === id);
  if (backend !== undefined) return backend;
  const known = backends.map(candidate => candidate.id).join(", ") || "none";
  throw new BackendResolutionStop(unit.name, `${named} ${id} for ${unit.name}, which is not a registered backend (registered: ${known}).`);
}

/** Why a unit gets no backend at all: no backend claims its language, and its subject names no model. */
type NoChoice = { backend: undefined; reason: string; why: string };

/**
 * The unit's first backend, as the routing rule in route-rules.ts orders the choices: the plan's override, the project
 * setting for the unit, the model a protocol names, the project setting for its language, its language's default, then
 * the model a state machine names. This finds what each choice names, reading a setting only when the rule can pick
 * it, as the order before the rule did, and words why it was chosen.
 */
function choose(unit: Unit, language: string, settings: BackendSettings, planOverride: BackendId | undefined, backends: readonly ProofBackend[]): Choice | NoChoice {
  const hasPlan = planOverride !== undefined;
  const forUnit = hasPlan || settings.units === undefined ? undefined : unitSetting(unit, settings.units);
  const unitSubject = hasPlan || forUnit !== undefined ? undefined : unit.subject;
  const subject = unitSubject ?? "none";
  const byLanguage = languageApplies(hasPlan, forUnit !== undefined, subject);
  const forLanguage = byLanguage ? Object.entries(settings.languages ?? {}).find(([key]) => languageOf(key) === language) : undefined;
  const byDefault = byLanguage && forLanguage === undefined ? defaultBackend(language, backends) : undefined;
  const route = firstRoute(hasPlan, planOverride ?? "", forUnit !== undefined, forUnit?.backend ?? "", subject,
    forLanguage !== undefined, forLanguage?.[1] ?? "", byDefault !== undefined, byDefault?.id ?? "");
  const rule = subjectRule(unitSubject);
  const about = rule === undefined ? "" : `${unit.name} is ${rule.why}. `;
  if (route.via === "none") return { backend: undefined, reason: `No backend verifies ${language} in place`, why: about };
  const id = route.backend;
  const chosen = (named: string, chosenBy: Choice["chosenBy"], why: string): Choice => ({ route, backend: registered(unit, id, backends, named), chosenBy, why });
  switch (route.via) {
    case "plan":
      return chosen("The plan names", "plan-override", `The plan names ${id} for ${unit.name}.`);
    case "unit-setting": {
      const named = `The project setting maps ${forUnit!.key} to`;
      return chosen(named, "project-setting", `${named} ${id}.`);
    }
    case "subject-model": {
      const named = `${unit.name} is ${rule!.why}, so it goes to`;
      return chosen(named, "unit-subject", `${named} ${id}.`);
    }
    case "language-setting": {
      const named = `The project setting maps ${forLanguage![0]} to`;
      return chosen(named, "project-setting", `${about}${named} ${id}.`);
    }
    case "language-default":
      return { route, backend: byDefault!, chosenBy: "language-default", why: `${about}${id} is the default backend for ${language}.` };
    default: {
      const named = `${about}No backend verifies ${language} in place, so it goes to`;
      return chosen(named, "unit-subject", `${named} ${id}.`);
    }
  }
}

const refusal = (backend: ProofBackend, reasons: readonly string[]) => `${backend.id} refused it: ${reasons.join("; ") || "no reason given"}.`;

async function supports(backend: ProofBackend, unit: Unit, signal: AbortSignal, cwd: string | undefined): Promise<Support> {
  signal.throwIfAborted();
  const support = await backend.supports(unit, signal, cwd);
  signal.throwIfAborted();
  return support;
}

/**
 * Resolves one unit's backend in the order the design gives: the plan's override, a project setting for the unit's
 * path, TLA+ for a protocol between several actors, a project setting for its language, then the language's default.
 * The language's own backend proves the code itself, so it goes first for a state machine too; its model, TLA+, takes it
 * when no backend claims its language, or when that backend refuses it. A unit no backend claims, whose subject names no
 * model, becomes a trusted boundary with tests. When a backend refuses a unit and the choice came from its subject, a
 * language setting or the default, the unit takes its subject's model or else the fallback the backend names, or becomes
 * a trusted boundary with tests when there is neither. An explicit choice for the unit is never replaced: a refusal of it
 * throws a BackendResolutionStop. `cwd` is the project the unit's files are in, for the backends that read
 * them; omitted, the process's working directory.
 */
export async function resolveBackend(
  unit: Unit,
  settings: BackendSettings,
  planOverride: BackendId | undefined,
  signal: AbortSignal,
  backends: readonly ProofBackend[] = registry,
  cwd?: string,
): Promise<Resolution> {
  signal.throwIfAborted();
  const choice = choose(unit, languageOf(unit.language), settings, planOverride, backends);
  if (choice.backend === undefined) {
    const why = `${choice.why}${choice.reason}, so ${unit.name} stays a trusted boundary with tests. If it is a protocol or a state machine, name that subject, and TLA+ checks a model of it.`;
    return { unit: unit.name, backend: null, reasons: [choice.reason], why };
  }
  let current = choice.backend;
  let first = true;
  const steps = [choice.why];
  const tried = [current.id];
  for (;;) {
    const support = await supports(current, unit, signal, cwd);
    if (support.ok) {
      if (first) return { unit: unit.name, backend: current.id, relation: support.relation.kind, chosenBy: choice.chosenBy, why: [choice.why, support.why].filter(Boolean).join(" ") };
      return { unit: unit.name, backend: current.id, relation: support.relation.kind, chosenBy: "fallback", why: [...steps, ...support.why ? [support.why] : []].join(" "), fellBackFrom: choice.backend.id };
    }
    const next = afterAnswer(choice.route, support.ok, first, support.fallback !== undefined, support.fallback ?? "", tried);
    if (next.action === "stop") {
      throw new BackendResolutionStop(unit.name, `${choice.why} ${refusal(choice.backend, support.reasons)} An explicit choice is never replaced by a fallback or a trusted boundary, so the plan stops here; change the choice or the unit.`,
        choice.chosenBy === "plan-override" ? { backend: choice.backend.id, reasons: support.reasons, ...support.fallback === undefined ? {} : { fallback: support.fallback } } : undefined);
    }
    steps.push(refusal(current, support.reasons));
    if (next.action === "trusted") {
      steps.push("It names no fallback, so no backend verifies this unit: it stays a trusted boundary with tests.");
      return { unit: unit.name, backend: null, refusedBy: current.id, reasons: support.reasons, why: steps.join(" ") };
    }
    if (next.action === "repeat") throw new BackendResolutionStop(unit.name, `${steps.join(" ")} Its fallback ${next.backend} already refused ${unit.name}.`);
    const viaModel = next.action === "model";
    current = registered(unit, next.backend, backends, viaModel ? `${unit.name}'s subject names the model` : `${current.id} names the fallback`);
    tried.push(current.id);
    steps.push(viaModel ? `It goes to ${current.id}, the model its subject names.` : `It falls back to ${current.id}.`);
    first = false;
  }
}
