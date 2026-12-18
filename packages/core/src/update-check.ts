import { closeSync, constants, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { execProgram, resolveProgram, spawnProgram, thisNode } from "./program-launch.ts";
import { compareRelease, isSourceCheckout, noticeDecision, type Release } from "./update-rules.ts";

const endpoint = "repos/githubnext/pdd-kit/releases/latest";
export const latestReleaseUrl = `https://api.github.com/${endpoint}`;
const lookupTimeoutMs = 10_000;
const releaseTag = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*))?$/;

function releaseParts(tag: string): (Release & { suffix?: string }) | undefined {
  const match = releaseTag.exec(tag);
  if (!match) return undefined;
  return { major: BigInt(match[1]!), minor: BigInt(match[2]!), patch: BigInt(match[3]!), stable: !match[4], suffix: match[4] };
}

export function compareVersions(a: string, b: string): number | undefined {
  const x = releaseParts(a);
  const y = releaseParts(b);
  if (!x || !y) return undefined;
  const order = compareRelease(x, y);
  if (order !== 0 || !x.suffix || !y.suffix) return order;
  return comparePrereleases(x.suffix.split("."), y.suffix.split("."));
}

function comparePrereleases(left: string[], right: string[]): number {
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const l = left[index];
    const r = right[index];
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    if (l === r) continue;
    const ln = /^\d+$/.test(l);
    const rn = /^\d+$/.test(r);
    if (ln !== rn) return ln ? -1 : 1;
    if (!ln) return l < r ? -1 : 1;
    const difference = BigInt(l) - BigInt(r);
    if (difference !== 0n) return difference < 0n ? -1 : 1;
  }
  return 0;
}

export function isStableRelease(tag: unknown): tag is string {
  return typeof tag === "string" && !/^v?0\.0\.0$/.test(tag) && !tag.includes("-") && releaseTag.test(tag);
}

async function githubCliTag(env: NodeJS.ProcessEnv): Promise<string | undefined> {
  const gh = resolveProgram("gh", env);
  if (!gh) return undefined;
  return new Promise(resolve => {
    execProgram(gh, ["api", "--hostname", "github.com", endpoint, "--jq", ".tag_name"], {
      env: { ...env, GH_PROMPT_DISABLED: "1" }, timeout: lookupTimeoutMs, windowsHide: true,
    }, (error, stdout) => resolve(error ? undefined : stdout.trimEnd())).stdin?.end();
  });
}

export async function latestStableRelease(fetchRelease?: typeof fetch, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  let tag: unknown = fetchRelease ? undefined : await githubCliTag(env);
  if (tag === undefined) {
    const response = await (fetchRelease ?? fetch)(latestReleaseUrl, {
      headers: { accept: "application/vnd.github+json", "user-agent": "pdd-kit" },
      signal: AbortSignal.timeout(lookupTimeoutMs),
    });
    if (response.status === 404) throw new Error("GitHub names no stable release of PDD Kit yet, or needs a sign-in with gh to show it");
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for PDD Kit's latest release`);
    tag = ((await response.json()) as { tag_name?: unknown }).tag_name;
  }
  if (!isStableRelease(tag)) throw new Error("GitHub returned no stable release tag for PDD Kit");
  return tag;
}

export const updateChecksOff = (env: NodeJS.ProcessEnv): boolean =>
  [env.PDD_KIT_NO_UPDATE_CHECK, env.PDD_KIT_OFFLINE].some(value => value !== undefined && value !== "" && value !== "0");

interface UpdateState {
  checkedAt?: number;
  latest?: string;
  shown?: string;
  shownAt?: number;
}

function statePath(env: NodeJS.ProcessEnv): string {
  const home = (process.platform === "win32" ? env.USERPROFILE : env.HOME) || homedir();
  if (!isAbsolute(home)) throw new Error("PDD Kit needs an absolute home folder to cache updates");
  return join(home, ".pdd-kit", "state", "update-check.json");
}

function readState(path: string): UpdateState {
  try {
    const state = JSON.parse(readFileSync(path, "utf8")) as unknown;
    if (typeof state !== "object" || state === null || Array.isArray(state)) return {};
    const { latest, shown, checkedAt, shownAt } = state as UpdateState;
    return {
      latest: isStableRelease(latest) ? latest : undefined,
      shown: isStableRelease(shown) ? shown : undefined,
      checkedAt: Number.isSafeInteger(checkedAt) ? checkedAt : undefined,
      shownAt: Number.isSafeInteger(shownAt) ? shownAt : undefined,
    };
  } catch (error) {
    if (error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

function withUpdateLock<T>(path: string, change: (state: UpdateState) => T): T | undefined {
  const native: typeof import("@githubnext/pdd-kit-natives") = createRequire(import.meta.url)("@githubnext/pdd-kit-natives");
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const fd = openSync(`${path}.lock`, constants.O_CREAT | constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0), 0o600);
  try {
    if (native.installLockTry(fd)) return change(readState(path));
  } finally {
    closeSync(fd);
  }
}

function writeState(path: string, state: UpdateState): void {
  const staged = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}`;
  try {
    writeFileSync(staged, `${JSON.stringify(state)}\n`, { flag: "wx", mode: 0o600 });
    renameSync(staged, path);
  } catch (error) {
    rmSync(staged, { force: true });
    throw error;
  }
}

export async function refreshLatestRelease(env: NodeJS.ProcessEnv = process.env, fetchRelease?: typeof fetch): Promise<void> {
  const latest = await latestStableRelease(fetchRelease, env);
  const path = statePath(env);
  for (const wait of [0, 25, 100, 250]) {
    if (wait) await delay(wait);
    const saved = withUpdateLock(path, state => {
      writeState(path, { ...state, latest });
      return true;
    });
    if (saved) return;
  }
  throw new Error("PDD Kit's update cache is busy");
}

export function refreshInBackground(env: NodeJS.ProcessEnv): void {
  const loader = fileURLToPath(new URL("../register-typescript.mjs", import.meta.url));
  const child = spawnProgram(thisNode, ["--import", loader, fileURLToPath(import.meta.url)], { detached: true, stdio: "ignore", windowsHide: true, env });
  child.on("error", () => {});
  child.unref();
}

export const pddKitVersion = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;

export const pddKitFolder = resolve(fileURLToPath(new URL("../../..", import.meta.url)));

export function runsFromCheckout(installed: string, app = pddKitFolder): boolean {
  return isSourceCheckout(installed.replace(/^v/, ""), existsSync(join(app, ".pdd-kit-installer")));
}

export interface UpdateNoticeOptions {
  app?: string;
  env?: NodeJS.ProcessEnv;
  installed?: string;
  now?: number;
  inProcess?: boolean;
  refresh?: (env: NodeJS.ProcessEnv) => unknown;
}

function nextNotice(state: UpdateState, installed: string, disabled: boolean, now: number) {
  const { latest, shown, checkedAt = -1, shownAt = -1 } = state;
  const stable = isStableRelease(latest);
  const order = stable ? compareVersions(latest, installed) : 0;
  if (order === undefined || !Number.isSafeInteger(order) || !Number.isSafeInteger(now) || now < 0) return undefined;
  if (!Number.isSafeInteger(checkedAt) || !Number.isSafeInteger(shownAt)) return undefined;
  const { lookup, show } = noticeDecision(installed, disabled, stable, order, shown === latest, checkedAt, shownAt, now);
  if (!lookup && !show && checkedAt <= now && shownAt <= now) return undefined;
  const next = { ...state };
  if (lookup || checkedAt > now) next.checkedAt = now;
  if (show || shownAt > now) next.shownAt = now;
  if (show) next.shown = latest;
  return { next, lookup, notice: show ? `PDD Kit ${latest} is available (installed: ${installed}). Run \`pdd-kit update\` to update.` : undefined };
}

export function updateNotice(options: UpdateNoticeOptions = {}): string | undefined {
  const installed = options.installed ?? pddKitVersion;
  const env = options.env ?? process.env;
  const now = options.now ?? Date.now();
  const disabled = updateChecksOff(env) || !releaseTag.test(installed) || runsFromCheckout(installed, options.app);
  try {
    const path = statePath(env);
    if (!nextNotice(disabled ? {} : readState(path), installed, disabled, now)) return undefined;
    return withUpdateLock(path, state => {
      const change = nextNotice(state, installed, disabled, now);
      if (!change) return undefined;
      writeState(path, change.next);
      if (change.lookup) {
        const refresh = options.refresh ?? (options.inProcess ? refreshLatestRelease : refreshInBackground);
        Promise.resolve().then(() => refresh(env)).catch(() => {});
      }
      return change.notice;
    });
  } catch {
    return undefined;
  }
}

if (import.meta.main) void refreshLatestRelease().catch(() => {});
