import { closeSync, constants, fstatSync, openSync } from "node:fs";
import { lstat } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

import { loadNativeBinding } from "@githubnext/pdd-kit-natives/binding";

import { containedFolder, NativeModuleMissing, type ContainedWrites } from "../backends/contained-writes.ts";
import { repositoryRoot } from "../plans/repository-root.ts";
import { printedPath } from "../workflows/lib/printed-path.ts";
import { isChatPlace, type ChatPlace } from "./chat-place.ts";
import { isPlanStep, isQuickStep, isSetupStep, tryKindOf, type PlanStep, type QuickStep, type SetupStep, type Step } from "./progress-rules.ts";
import { openBelow } from "./project-files.ts";
import { planClaimRefusal, quickClaimRefusal, setupClaimRefusal, triesAfter } from "./step-rules.ts";

export interface HistoryEntry { step: Step; at: string; try?: number; backend?: string; note?: string; chat?: ChatPlace }
export interface PlanProgress { slug: string; step?: PlanStep; tries: { review: number; attack: number }; backends: string[]; note?: string; history: HistoryEntry[] }
export interface SetupProgress { backend: string; step: SetupStep; at: string; chat?: ChatPlace }
export interface QuickProgress { step: QuickStep; note?: string; at: string; chat?: ChatPlace }
export type ActiveEntry = { kind: "plan"; slug: string } | { kind: "setup"; backend: string } | { kind: "quick" };

/** One project's verification progress: every backend's setup, every plan in order, the inline work, and what moved last. */
export interface ProgressRecord { version: 1; setup: SetupProgress[]; plans: PlanProgress[]; quick?: QuickProgress; active?: ActiveEntry }

/** What a step is claimed about: one plan, one backend's setup, or the inline work that has no plan. */
export type StepTarget = { kind: "plan"; slug: string } | { kind: "setup"; backend: string } | { kind: "quick" };

/** A skill's claim that the run reached `step`, before its evidence is checked. */
export interface StepClaim { target: StepTarget; step: Step; try?: number; backend?: string; note?: string; chat?: ChatPlace }

export const emptyRecord = (): ProgressRecord => ({ version: 1, setup: [], plans: [] });

/** Where a project keeps the progress it doesn't commit: a folder that ignores itself in git. */
export const stateFolder = (root: string) => join(root, ".pdd-kit", "state");
export const progressFile = (root: string) => join(stateFolder(root), "progress.json");
const lockFile = (root: string) => join(stateFolder(root), "progress.lock");
const ignoreFile = (root: string) => join(stateFolder(root), ".gitignore");

const maxPlanKeyLength = 4096;

export function isPlanKey(key: string): boolean {
  if (key.length > maxPlanKeyLength) return false;
  const parts = key.split("/");
  const name = parts.at(-1)!;
  if (/^(?:__plan__|__research__)$/i.test(name) || /\.md$/i.test(name)) return false;
  return parts.every(part => part !== "" && part.trim() === part && !part.endsWith(".") && !/[\\:*?"<>|\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(part));
}

export const planFile = (root: string, key: string) => join(root, "plans", `${key}.md`);

/** The folder a project's progress belongs to: the top of the git repository `cwd` is in, else `cwd` itself. */
export async function progressRoot(cwd: string, signal?: AbortSignal): Promise<string> {
  return await repositoryRoot(resolve(cwd), signal) ?? resolve(cwd);
}

/** A record the reader can't trust: its file isn't JSON, or isn't a progress record. Never overwritten. */
export class RecordUnreadable extends Error {}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const optionalText = (value: unknown) => value === undefined || isText(value);
const optionalPlace = (value: unknown) => value === undefined || isChatPlace(value);
/**
 * A backend's name as pdd-kit's backends are named: lowercase letters, digits and dashes. A receipt's file is named after
 * it, so a name that could leave the receipts' folder, such as `..` or one with a `/`, makes the record unread.
 */
const isBackendName = (value: unknown): value is string => isText(value) && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const isCount = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

function isHistoryEntry(value: unknown): value is HistoryEntry {
  return isObject(value) && isText(value.step) && (isPlanStep(value.step) || isSetupStep(value.step) || isQuickStep(value.step)) && isText(value.at)
    && (value.try === undefined || isCount(value.try)) && (value.backend === undefined || isBackendName(value.backend)) && optionalText(value.note) && optionalPlace(value.chat);
}

function isPlanProgress(value: unknown): value is PlanProgress {
  return isObject(value) && isText(value.slug) && isPlanKey(value.slug) && (value.step === undefined || (isText(value.step) && isPlanStep(value.step)))
    && isObject(value.tries) && isCount(value.tries.review) && isCount(value.tries.attack)
    && Array.isArray(value.backends) && value.backends.every(isBackendName) && optionalText(value.note)
    && Array.isArray(value.history) && value.history.every(isHistoryEntry);
}

const isSetupProgress = (value: unknown): value is SetupProgress =>
  isObject(value) && isBackendName(value.backend) && isText(value.step) && isSetupStep(value.step) && isText(value.at) && optionalPlace(value.chat);

const isQuickProgress = (value: unknown): value is QuickProgress =>
  isObject(value) && isText(value.step) && isQuickStep(value.step) && optionalText(value.note) && isText(value.at) && optionalPlace(value.chat);

const isActive = (value: unknown): value is ActiveEntry =>
  isObject(value) && ((value.kind === "plan" && isText(value.slug) && isPlanKey(value.slug)) || (value.kind === "setup" && isBackendName(value.backend)) || value.kind === "quick");

/** `text` as a progress record, or a {@link RecordUnreadable} naming what is wrong with it. */
export function parseRecord(text: string, path: string): ProgressRecord {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new RecordUnreadable(`${printedPath(path)} isn't JSON (${(error as Error).message}), so pdd-kit leaves it as it is: remove it to start the progress record again.`);
  }
  if (!isObject(value) || value.version !== 1 || !Array.isArray(value.setup) || !value.setup.every(isSetupProgress)
    || !Array.isArray(value.plans) || !value.plans.every(isPlanProgress)
    || (value.quick !== undefined && !isQuickProgress(value.quick)) || (value.active !== undefined && !isActive(value.active))) {
    throw new RecordUnreadable(`${printedPath(path)} isn't a progress record this pdd-kit reads, so pdd-kit leaves it as it is: remove it to start the progress record again.`);
  }
  // The writer keeps one setup entry per backend and one plan per slug, replacing each in place; a record edited by hand
  // to hold two keeps the last.
  const setup = value.setup as SetupProgress[];
  const plans = value.plans as PlanProgress[];
  return {
    ...value,
    setup: setup.filter((entry, k) => !setup.slice(k + 1).some(later => later.backend === entry.backend)),
    plans: plans.filter((plan, k) => !plans.slice(k + 1).some(later => later.slug === plan.slug)),
  } as unknown as ProgressRecord;
}

/** The project's progress record: empty when it has none. Throws {@link RecordUnreadable} for a file it can't trust. */
export async function readProgress(root: string): Promise<ProgressRecord> {
  const path = progressFile(root);
  let text: string | undefined;
  try {
    text = await readProjectFile(root, path);
  } catch (error) {
    throw new RecordUnreadable(`${printedPath(path)} can't be read: ${(error as Error).message}`);
  }
  return text === undefined ? emptyRecord() : parseRecord(text, path);
}

/**
 * The text of the project's file `path`, below `root`, read through the project's folder handle, never through a link
 * at or below `root` (see containedFolder), or, without the native module, opened without following one (see
 * openBelow): undefined when it, or a folder on the way, isn't there. A link on the way, or at `path`, throws, as does
 * anything but a regular file there. A link above `root`, as macOS's /var, is the person's own.
 */
export async function readProjectFile(root: string, path: string): Promise<string | undefined> {
  let files: ContainedWrites;
  try {
    files = await containedFolder(root);
  } catch (error) {
    if (!(error instanceof NativeModuleMissing)) throw error;
    // Without the native module, as where a release's module doesn't load, the file is opened first and looked at,
    // never through a link at or below the project's root (see openBelow), so the record still reads.
    const opened = await openBelow(root, path);
    if (opened.kind === "missing") return undefined;
    if (opened.kind !== "file") throw new Error(`${printedPath(path)} isn't a regular file of its own, so it isn't read`);
    try {
      return await opened.handle.readFile("utf8");
    } finally {
      await opened.handle.close();
    }
  }
  try {
    return (await files.read(path))?.text;
  } finally {
    files.close();
  }
}

/** The plan `slug` in `record`, added at the end when it isn't there yet. */
function planIn(record: ProgressRecord, slug: string): PlanProgress {
  let plan = record.plans.find(entry => entry.slug === slug);
  if (plan === undefined) {
    plan = { slug, tries: { review: 0, attack: 0 }, backends: [], history: [] };
    record.plans.push(plan);
  }
  return plan;
}

/**
 * Why `claim` doesn't fit the steps of its target, or undefined when it does: step-rules.ts's planClaimRefusal,
 * setupClaimRefusal and quickClaimRefusal decide, on the plan's step and tries this reads from `record`. A claim's try is
 * a whole number, as `pdd-kit tool progress record` reads it.
 */
export function claimRefusal(record: ProgressRecord, claim: StepClaim): string | undefined {
  const { target, step } = claim;
  const tryGiven = claim.try !== undefined;
  if (target.kind === "plan") {
    const plan = record.plans.find(entry => entry.slug === target.slug);
    const kind = tryKindOf(step);
    return planClaimRefusal(isPlanKey(target.slug), target.slug, step, plan?.step ?? "", kind === undefined ? 0 : plan?.tries[kind] ?? 0, tryGiven, claim.try ?? 0, claim.backend !== undefined, Boolean(claim.note?.trim())) || undefined;
  }
  if (target.kind === "setup") return setupClaimRefusal(step, tryGiven) || undefined;
  return quickClaimRefusal(step, tryGiven) || undefined;
}

/** `record` with `claim` applied at time `at`. The claim must have passed {@link claimRefusal} and its evidence. */
export function applyClaim(record: ProgressRecord, claim: StepClaim, at: string): ProgressRecord {
  const next: ProgressRecord = structuredClone(record);
  const { target, step } = claim;
  const chat = claim.chat === undefined ? {} : { chat: structuredClone(claim.chat) };
  if (target.kind === "plan") {
    const plan = planIn(next, target.slug);
    const planStep = step as PlanStep;
    plan.step = planStep;
    plan.tries = triesAfter(planStep, claim.try !== undefined, claim.try ?? 0, plan.tries.review, plan.tries.attack);
    if (claim.backend !== undefined && !plan.backends.includes(claim.backend)) plan.backends.push(claim.backend);
    if (claim.note !== undefined) plan.note = claim.note;
    else if (planStep !== "blocked" && planStep !== "failed") delete plan.note;
    plan.history.push({ step, at, ...claim.try === undefined ? {} : { try: claim.try }, ...claim.backend === undefined ? {} : { backend: claim.backend }, ...claim.note === undefined ? {} : { note: claim.note }, ...chat });
    next.active = { kind: "plan", slug: target.slug };
  } else if (target.kind === "setup") {
    const entry = next.setup.find(setup => setup.backend === target.backend);
    if (entry === undefined) next.setup.push({ backend: target.backend, step: step as SetupStep, at, ...chat });
    else {
      Object.assign(entry, { step, at, ...chat });
      if (claim.chat === undefined) delete entry.chat;
    }
    next.active = { kind: "setup", backend: target.backend };
  } else if (step === "quick.done") {
    delete next.quick;
    if (next.active?.kind === "quick") delete next.active;
  } else {
    next.quick = { step: step as QuickStep, at, ...claim.note === undefined ? {} : { note: claim.note }, ...chat };
    next.active = { kind: "quick" };
  }
  return next;
}

/** `record` with each of `slugs` among its plans, in that order after the plans it has; plans it has keep their place. */
export function declarePlans(record: ProgressRecord, slugs: readonly string[]): ProgressRecord {
  const next: ProgressRecord = structuredClone(record);
  for (const slug of slugs) planIn(next, slug);
  return next;
}

/** Another pdd-kit holds the record's lock for longer than a record takes. */
export class RecordBusy extends Error {}

const sleep = (ms: number) => new Promise(done => setTimeout(done, ms));

/**
 * Opens the record's lock file `lock` to lock it: never through a link at its name, never waiting on a pipe, and only
 * while what is open is the regular file the name holds, looked at without following one (Windows has no refusing
 * open). Throws otherwise.
 */
async function openLock(lock: string): Promise<number> {
  // Opened to be locked alone, nothing read or written: flock, and LockFileEx on Windows, take a read-only file.
  const fd = openSync(lock, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd, { bigint: true });
    const named = await lstat(lock, { bigint: true });
    if (!opened.isFile() || !named.isFile() || opened.dev !== named.dev || opened.ino !== named.ino) throw new Error(`${printedPath(lock)} isn't a regular file of its own`);
    return fd;
  } catch (error) {
    closeSync(fd);
    throw error;
  }
}

/**
 * Runs `work` holding the record's lock, so two records never lose each other's step. The lock is the system's own on
 * the file progress.lock (flock, or LockFileEx on Windows, through the native module): the system lets it go when its
 * holder closes the file or ends, so a lock is never taken from a pdd-kit still working, however long its evidence
 * takes, and one a stopped pdd-kit held never holds a record up. The file is made once through the project's folder
 * handle and never removed, so no pdd-kit removes another's lock, and what it holds says nothing.
 */
export async function holdingProgressLock<T>(files: ContainedWrites, root: string, work: () => Promise<T>): Promise<T> {
  return holdingStateLock(files, lockFile(root), work);
}

async function holdingStateLock<T>(files: ContainedWrites, lock: string, work: () => Promise<T>): Promise<T> {
  await files.writeNew(lock, "");
  if (await files.kind(lock) !== "file") throw new Error(`${printedPath(lock)} isn't a regular file, so the record can't be locked`);
  const native = await loadNativeBinding();
  const deadline = Date.now() + 10_000;
  for (;;) {
    const fd = await openLock(lock);
    let held = false;
    try {
      held = native.installLockTry(fd);
      if (held) return await work();
    } finally {
      closeSync(fd);
    }
    if (Date.now() > deadline) throw new RecordBusy(`another pdd-kit has held ${printedPath(lock)} for 10 seconds, so nothing was recorded: try again once it has finished`);
    await sleep(50);
  }
}

/**
 * Makes the state folder ignore itself in git, so nothing in it is ever committed: its .gitignore is `*` alone. One that
 * isn't there is made; one that holds anything else, which could ignore less, is written over with `*`. A .gitignore
 * that is a link, or anything but a regular file, throws, and nothing is recorded.
 */
async function ensureIgnored(files: ContainedWrites, root: string): Promise<void> {
  if (await files.writeNew(ignoreFile(root), "*\n")) return;
  const found = await files.read(ignoreFile(root));
  if (found === undefined) throw new Error(`${printedPath(ignoreFile(root))} can't be read, so the state folder may not ignore itself in git`);
  if (found.text !== "*\n") await files.replace(ignoreFile(root), Buffer.from("*\n"));
}

/**
 * A name in the state folder: lowercase names, each starting with a letter or digit, joined by the system's separator,
 * as join makes one, so never `..`, an absolute path or another separator.
 */
const stateName = new RegExp(`^[a-z0-9][a-z0-9._-]*(?:${sep === "\\" ? "\\\\" : "/"}[a-z0-9][a-z0-9._-]*)*$`);

/**
 * Changes the project's record under its lock: `change` gets the current record and returns the new one, or a reason
 * it refuses, which leaves the file as it was. Returns what `change` returned.
 */
export async function changeProgress(root: string, change: (record: ProgressRecord) => Promise<ProgressRecord | { refused: string }>): Promise<ProgressRecord | { refused: string }> {
  const files = await containedFolder(root);
  try {
    await ensureIgnored(files, root);
    return await holdingProgressLock(files, root, async () => {
      const found = await files.read(progressFile(root));
      const record = found === undefined ? emptyRecord() : parseRecord(found.text, progressFile(root));
      const result = await change(record);
      if (!("refused" in result)) await files.replace(progressFile(root), Buffer.from(`${JSON.stringify(result, null, 2)}\n`));
      return result;
    });
  } finally {
    files.close();
  }
}

/**
 * Whether the project keeps a progress record: its state folder is there, as a folder, looked up through the project's
 * folder handle, so neither it nor .pdd-kit above it is a link.
 */
export async function keepsProgress(root: string): Promise<boolean> {
  try {
    const files = await containedFolder(root);
    try {
      return await files.kind(stateFolder(root)) === "folder";
    } finally {
      files.close();
    }
  } catch {
    return false;
  }
}

/**
 * Writes `text` to `name` in the project's state folder, when the project keeps progress there, and makes the folder
 * ignore itself in git first. `name` must be a name in the state folder, `/` between its parts (see stateName): any
 * other, as one with `..`, an absolute path or a backslash, throws, and nothing is written.
 */
export async function writeState(root: string, name: string, text: string | ((current: string | undefined) => string | undefined)): Promise<boolean> {
  if (!stateName.test(name)) throw new Error(`${JSON.stringify(name)} isn't a name in the state folder, so nothing was written`);
  const files = await containedFolder(root);
  try {
    if (await files.kind(stateFolder(root)) !== "folder") return false;
    await ensureIgnored(files, root);
    const path = join(stateFolder(root), name);
    if (typeof text === "string") {
      await files.replace(path, Buffer.from(text));
      return true;
    }
    return await holdingStateLock(files, `${path}.lock`, async () => {
      const current = await files.read(path);
      const updated = text(current?.text);
      if (updated === undefined) return false;
      await files.replace(path, Buffer.from(updated));
      return true;
    });
  } finally {
    files.close();
  }
}
