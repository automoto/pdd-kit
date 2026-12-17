import { access, readdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { normalizeLanguage } from "../workflows/lib/divergence-probes.ts";
import { isUnitPackage, modelRoot, modelSuffix, unitSource } from "./layout.ts";
import { folderProblems, isBackendFolder, registryFaults, skillProblems, subjectNamed, type BackendFacts, type FolderFacts, type SkillFacts } from "./registry-check-rules.ts";
import { inPlaceFirst, subjectModel } from "./route-rules.ts";
import type { BackendId, ProofBackend, UnitSubject } from "./types.ts";

/** Every subject a unit may have. */
export const unitSubjects = ["protocol", "state-machine", "pure-function", "stateful-or-async"] as const satisfies readonly UnitSubject[];

/**
 * The model each subject goes to. A unit's language's own backend (LemmaScript for TypeScript, Verus for Rust, Pulse for
 * C and C#) proves the code that ships, so it goes first whenever one claims the language and its tool accepts the unit;
 * a model is a second artifact tied to the code only by replay tests. A state machine's model is TLA+, whose model
 * checker explores every order of its events. A protocol between several actors goes to TLA+ directly, because its
 * guarantees are about how separate programs interleave, which no in-place proof of one program's code states. A pure
 * function and other stateful or async code have no model: their language's backend takes them, with its own fallback.
 */
export const subjectBackends: Readonly<Partial<Record<UnitSubject, BackendId>>> = Object.fromEntries(
    unitSubjects.flatMap(subject => subjectModel(subject) === "" ? [] : [[subject, subjectModel(subject)]]));

/** The subjects whose model takes a unit only when its language's own backend can't: no backend claims the language, or its tool refuses the unit. */
export const inPlaceFirstSubjects: ReadonlySet<UnitSubject> = new Set(unitSubjects.filter(subject => inPlaceFirst(subject)));

const subjectWhy: Readonly<Record<UnitSubject, string>> = {
    protocol: "a protocol between several actors, whose guarantees hold over every interleaving its model checker explores",
    "state-machine": "one program's state machine, which its language's own backend proves in place when its tool accepts the code, and a TLA+ model checks otherwise",
    "pure-function": "a pure function, which its language's own backend verifies in place",
    "stateful-or-async": "stateful or async code, which its language's own backend proves in place when its tool accepts the code",
};

/** A unit's subject from what a plan wrote, `Protocol`, `pure function` or `stateful_or_async` alike; undefined for none or for a word that names no subject. */
export function unitSubjectOf(text: string | undefined): UnitSubject | undefined {
    const word = (text ?? "").trim().toLowerCase().replace(/[\s_]+/g, "-");
    const subject = subjectNamed(word, [...unitSubjects]);
    return subject === "" ? undefined : subject as UnitSubject;
}

/**
 * The rule for one subject: the model it names, or none when the language decides (a pure function, or no subject),
 * whether its language's own backend goes first, and the words the plan's reason uses.
 */
export function subjectRule(subject: UnitSubject | undefined): { backend: BackendId | undefined; inPlaceFirst: boolean; why: string } | undefined {
    if (subject === undefined) return undefined;
    const model = subjectModel(subject);
    return { backend: model === "" ? undefined : model, inPlaceFirst: inPlaceFirst(subject), why: subjectWhy[subject] };
}

/** A folder under src/backends/ with this suffix holds code backends share and exports no backend. */
export const kitSuffix = "-kit";

/** The export a backend folder's index.ts names its backend by: the folder in camelCase, so `pulse-c` exports `pulseC`. */
export const backendExportName = (folder: string) => folder.replace(/-([a-z0-9])/g, (_, next: string) => next.toUpperCase());

const isFunction = (value: unknown) => typeof value === "function";
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Whether `value` has the shape of a ProofBackend, so a folder that exports something else under its name is caught. */
export function isProofBackend(value: unknown): value is ProofBackend {
  if (!isObject(value)) return false;
  const { setup, commands, ci, tools, terms } = value;
  return typeof value.id === "string" && value.id !== "" && typeof value.title === "string"
    && Array.isArray(value.languages) && isFunction(value.supports)
    && isObject(setup) && Array.isArray(setup.pins) && Array.isArray(setup.install) && isObject(setup.ready)
    && Array.isArray(value.translators)
    && isObject(commands) && isFunction(commands.check) && isFunction(commands.prove)
    && isObject(ci) && Array.isArray(ci.install) && Array.isArray(ci.steps)
    && Array.isArray(value.skills) && value.skills.every(skill => typeof skill === "string")
    && isObject(tools) && Object.values(tools).every(tool => isObject(tool) && isFunction(tool.run))
    && isObject(terms) && Array.isArray(terms.trustedBase) && Array.isArray(terms.names);
}

/**
 * What is wrong with a list of backends: a repeated id, a language two backends claim, a claim that is no language key,
 * or a layout out of its place. A model backend keeps every artifact in the unit's folder beside its source;
 * an in-place backend has no folder: its spec is on the unit's own source and every other place starts with the unit's
 * own crate or package. Places are compared as the layout writes them, never normalized or resolved.
 */
export function registryProblems(backends: readonly ProofBackend[]): string[] {
  return registryFaults(backends.map(backendFacts), unitSource);
}

/** A backend as the registry check reads it: its layout's places in order, and each language it claims once, with its key. */
function backendFacts(backend: ProofBackend): BackendFacts {
  const { layout } = backend.setup;
  const places = [layout.model, layout.env, layout.specModule, layout.spots, layout.clients, layout.trust, layout.crosscheck]
    .filter(place => place !== undefined);
  const claims = [...new Set(backend.languages)].map(name => {
    const key = normalizeLanguage(name);
    return { name, normalizes: key !== undefined, key: key ?? "" };
  });
  return { id: backend.id, inPlace: isUnitPackage(layout.root), root: layout.root, modelRoot, spec: layout.spec, places, claims };
}

/**
 * What is wrong between the backend folders under `root` and the registry: a folder, other than a `-kit` or `.model` one, whose
 * index.ts doesn't export a ProofBackend named for the folder in camelCase with the folder's name as its id, a folder
 * the registry leaves out, or a registered backend with no folder.
 */
export async function backendFolderProblems(root: string, registered: readonly ProofBackend[]): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  const folders = entries.filter(entry => !entry.name.endsWith(modelSuffix) && isBackendFolder(entry.name, entry.isDirectory(), kitSuffix)).map(entry => entry.name).sort();
  const facts: FolderFacts[] = [];
  for (const folder of folders) {
    const exportName = backendExportName(folder);
    const index = join(root, folder, "index.ts");
    const hasIndex = await access(index).then(() => true, () => false);
    const exported: unknown = hasIndex ? (await import(pathToFileURL(index).href) as Record<string, unknown>)[exportName] : undefined;
    const backend = isProofBackend(exported) ? exported : undefined;
    facts.push({
      name: folder,
      exportName,
      hasIndex,
      exportsBackend: backend !== undefined,
      exportedId: backend?.id ?? "",
      listed: backend !== undefined && registered.includes(backend),
    });
  }
  return folderProblems(facts, registered.map(backend => backend.id));
}

/** Each skill a backend names that isn't a `<name>/SKILL.md` under `skillsRoot`. */
export async function missingSkills(backends: readonly ProofBackend[], skillsRoot: string): Promise<string[]> {
  const skills: SkillFacts[] = [];
  for (const backend of backends) {
    for (const skill of backend.skills) {
      skills.push({ backend: backend.id, skill, present: await access(join(skillsRoot, skill, "SKILL.md")).then(() => true, () => false) });
    }
  }
  return skillProblems(skills);
}
