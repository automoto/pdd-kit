import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { test } from "node:test";

import { leavesFolder } from "../src/leaves-folder.ts";
import { below, lscCommandFrom } from "../src/backends/lemmascript/lsc-package-rules.ts";
import { lscPackage } from "../src/backends/lemmascript/lsc-package.ts";
import { lscLockFile } from "../src/backends/lemmascript/lsc-lock.ts";
import { lscLock, lscPin } from "../src/backends/lemmascript/pins.ts";
import { readLockfile, lscLockLimit } from "../src/backends/lemmascript/lsc-package.ts";
import { realPathAsStored } from "../src/workflows/lib/repository-paths.ts";
import { printedPath } from "../src/workflows/lib/printed-path.ts";
import { temporary } from "./support/hermetic.ts";
import { seeded } from "./support/seeded.ts";

// lsc-package-rules.ts decides what lsc-package.ts's lscPackage decided inline: whether each path stays below its
// folder, which lsc command a manifest names, and whether a folder is the pinned lemmascript package, or the first fact
// that says it isn't. This test runs the rules, and lscPackage built on them, against lscPackage as it was before, on
// inputs from a fixed seed and on folders laid out each way a fact can go wrong.

/** lscPackage before lsc-package-rules.ts, whole. */
function oldLscPackage(version: string, given: string): { entry: string; dist: string; morph: string } {
  const folder = resolve(given);
  const stop = (why: string): never => {
    throw new Error(`lemmascript ${version} isn't installed as PDD Kit installs it in ${printedPath(folder)}: ${why}. Install it there with the command PDD Kit's LemmaScript knowledge prints`);
  };
  const inside = (outer: string, path: string) => {
    const rel = relative(outer, path);
    return rel !== "" && !leavesFolder(rel);
  };
  const real = (path: string, what: string) => {
    try {
      return realPathAsStored(path);
    } catch {
      return stop(`${what} isn't there`);
    }
  };
  const home = real(folder, "the folder");
  const pkg = real(join(home, "node_modules", "lemmascript"), "node_modules/lemmascript");
  if (!inside(home, pkg)) stop(`node_modules/lemmascript leads to ${pkg}, outside the folder`);
  let manifest: { name?: unknown; version?: unknown; bin?: unknown } | undefined;
  try {
    manifest = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")) as typeof manifest;
  } catch {
    stop("node_modules/lemmascript has no package.json it can read");
  }
  if (manifest?.name !== "lemmascript") stop(`node_modules/lemmascript's package.json names ${JSON.stringify(manifest?.name)}, not lemmascript`);
  if (manifest?.version !== version) stop(`node_modules/lemmascript is version ${String(manifest?.version)}`);
  const bins = manifest?.bin;
  const bin = typeof bins === "string" ? bins : typeof bins === "object" && bins !== null ? (bins as Record<string, unknown>).lsc : undefined;
  if (typeof bin !== "string") return stop("its package.json names no lsc command");
  const entry = real(resolve(pkg, bin), `its lsc command, ${bin},`);
  if (!inside(pkg, entry) || !statSync(entry).isFile()) stop(`its lsc command, ${bin}, isn't a file inside the package`);
  let morph = "";
  try {
    morph = realPathAsStored(createRequire(entry).resolve("ts-morph"));
  } catch {
    stop("lsc's ts-morph can't be found from it");
  }
  if (!inside(home, morph)) stop(`lsc would load ts-morph from ${morph}, outside the folder`);
  const bytes = readLockfile(join(home, "package-lock.json"));
  if (bytes === "missing") stop("its package-lock.json isn't there, so what it pulls in wasn't installed from the lockfile PDD Kit pins");
  if (bytes === "unread") stop(`its package-lock.json isn't a file of at most ${lscLockLimit} bytes it can read, so what it pulls in wasn't installed from the lockfile PDD Kit pins`);
  const lock = createHash("sha256").update(bytes as Buffer).digest("hex");
  if (lock !== lscLock.sha256) stop(`its package-lock.json has SHA-256 ${lock}, not ${lscLock.sha256}, the lockfile PDD Kit pins, so what it pulls in may be other packages`);
  return { entry, dist: dirname(entry), morph };
}

/** What a call answers: the package, or the message it throws. */
const answer = (call: () => unknown) => {
  try {
    return { ok: call() };
  } catch (error) {
    return { error: (error as Error).message };
  }
};

test("below decides what the inside test before it did, on relative paths from a fixed seed, either separator and absolute ones included", () => {
  const draw = seeded(20261211);
  const pieces = ["..", ".", "a", "..cache", "node_modules", "/", "\\", "C:", "lemmascript", "", "...", "é", "😀"];
  let inside = 0;
  for (let k = 0; k < 100_000; k++) {
    const rel = Array.from({ length: draw(5) }, () => pieces[draw(pieces.length)]!).join(draw(2) === 0 ? "/" : "\\");
    const old = rel !== "" && !leavesFolder(rel);
    assert.equal(below(rel, isAbsolute(rel)), old, JSON.stringify(rel));
    if (old) inside++;
  }
  assert.ok(inside > 10_000, `only ${inside} paths inside`);
});

test("lscCommandFrom names the lsc command the manifest's bin named before, for every form a bin can take", () => {
  const forms: unknown[] = ["tools/dist/lsc.js", "", { lsc: "tools/dist/lsc.js" }, { lsc: "" }, { lsc: 1 }, { lsc: null }, { other: "x" }, {}, [], ["tools/dist/lsc.js"], null, undefined, 1, true];
  for (const bins of forms) {
    const old = typeof bins === "string" ? bins : typeof bins === "object" && bins !== null ? (bins as Record<string, unknown>).lsc : undefined;
    const binKind = typeof bins === "string" ? 0 : typeof bins === "object" && bins !== null ? 1 : 2;
    const lsc = binKind === 1 ? (bins as Record<string, unknown>).lsc : undefined;
    const command = lscCommandFrom(binKind, typeof lsc === "string");
    assert.equal(command !== 0, typeof old === "string", JSON.stringify(bins));
    if (command !== 0) assert.equal(command === 1 ? bins : lsc, old, JSON.stringify(bins));
  }
});

/** A lemmascript package laid out in a fresh folder as `shape` says, as npm installs it from the pinned lockfile unless told otherwise. */
type Shape = {
  folder?: boolean; pkg?: "dir" | "missing" | "outside"; manifest?: string | undefined; entry?: "file" | "missing" | "dir";
  morph?: "inside" | "missing" | "above"; lock?: "pinned" | "other" | "missing" | "dir";
};
function lay(root: string, name: string, shape: Shape): string {
  const folder = join(root, name);
  if (shape.folder === false) return folder;
  mkdirSync(join(folder, "node_modules"), { recursive: true });
  const pkg = shape.pkg === "outside" ? join(root, `${name}-elsewhere`, "lemmascript") : join(folder, "node_modules", "lemmascript");
  if (shape.pkg !== "missing") {
    mkdirSync(join(pkg, "tools", "dist"), { recursive: true });
    if (shape.pkg === "outside") symlinkSync(pkg, join(folder, "node_modules", "lemmascript"), "junction");
    const manifest = "manifest" in shape ? shape.manifest : JSON.stringify({ name: "lemmascript", version: lscPin.version, bin: { lsc: "tools/dist/lsc.js" } });
    if (manifest !== undefined) writeFileSync(join(pkg, "package.json"), manifest);
    if (shape.entry === "dir") mkdirSync(join(pkg, "tools", "dist", "lsc.js"));
    else if (shape.entry !== "missing") writeFileSync(join(pkg, "tools", "dist", "lsc.js"), "#!/usr/bin/env node\n");
  }
  if (shape.morph === "above") {
    mkdirSync(join(root, "node_modules", "ts-morph"), { recursive: true });
    writeFileSync(join(root, "node_modules", "ts-morph", "index.js"), "");
  } else if (shape.morph !== "missing") {
    mkdirSync(join(folder, "node_modules", "ts-morph"), { recursive: true });
    writeFileSync(join(folder, "node_modules", "ts-morph", "index.js"), "");
  }
  if (shape.lock === "dir") mkdirSync(join(folder, "package-lock.json"));
  else if (shape.lock === "other") writeFileSync(join(folder, "package-lock.json"), "{}\n");
  else if (shape.lock !== "missing") writeFileSync(join(folder, "package-lock.json"), readFileSync(lscLockFile));
  return folder;
}

const manifest = (fields: Record<string, unknown>) => JSON.stringify({ name: "lemmascript", version: lscPin.version, bin: { lsc: "tools/dist/lsc.js" }, ...fields });

/** Each way a fact can go wrong, one at a time, the outcome it is (lscRefusal's answer), and the reason lscPackage gives for it. */
const ablations: { name: string; reason: number; shape: Shape; why: RegExp }[] = [
  { name: "no folder", reason: 1, shape: { folder: false }, why: /: the folder isn't there\./ },
  { name: "no package", reason: 2, shape: { pkg: "missing" }, why: /: node_modules\/lemmascript isn't there\./ },
  { name: "a package linked in from outside", reason: 3, shape: { pkg: "outside" }, why: /: node_modules\/lemmascript leads to .*, outside the folder\./ },
  { name: "no package.json", reason: 4, shape: { manifest: undefined }, why: /: node_modules\/lemmascript has no package\.json it can read\./ },
  { name: "a package.json that isn't JSON", reason: 4, shape: { manifest: "{" }, why: /: node_modules\/lemmascript has no package\.json it can read\./ },
  { name: "another name", reason: 5, shape: { manifest: manifest({ name: "lemmascript-fork" }) }, why: /: node_modules\/lemmascript's package\.json names "lemmascript-fork", not lemmascript\./ },
  { name: "a name that isn't text", reason: 5, shape: { manifest: manifest({ name: 5 }) }, why: /: node_modules\/lemmascript's package\.json names 5, not lemmascript\./ },
  { name: "another version", reason: 6, shape: { manifest: manifest({ version: "0.6.5" }) }, why: /: node_modules\/lemmascript is version 0\.6\.5\./ },
  { name: "a version that isn't text", reason: 6, shape: { manifest: manifest({ version: 0.619 }) }, why: /: node_modules\/lemmascript is version 0\.619\./ },
  { name: "no bin", reason: 7, shape: { manifest: manifest({ bin: undefined }) }, why: /: its package\.json names no lsc command\./ },
  { name: "a bin without lsc", reason: 7, shape: { manifest: manifest({ bin: { other: "tools/dist/lsc.js" } }) }, why: /: its package\.json names no lsc command\./ },
  { name: "a bin that leads outside the package", reason: 9, shape: { manifest: manifest({ bin: { lsc: "../ts-morph/index.js" } }) }, why: /: its lsc command, \.\.\/ts-morph\/index\.js, isn't a file inside the package\./ },
  { name: "an absolute bin", reason: 8, shape: { manifest: manifest({ bin: resolve("/", "lsc.js") }) }, why: /: its lsc command, .*lsc\.js, isn't there\./ },
  { name: "an lsc command that isn't there", reason: 8, shape: { entry: "missing" }, why: /: its lsc command, tools\/dist\/lsc\.js, isn't there\./ },
  { name: "an lsc command that is a folder", reason: 9, shape: { entry: "dir" }, why: /: its lsc command, tools\/dist\/lsc\.js, isn't a file inside the package\./ },
  { name: "no ts-morph", reason: 10, shape: { morph: "missing" }, why: /: lsc's ts-morph can't be found from it\./ },
  { name: "a ts-morph above the folder", reason: 11, shape: { morph: "above" }, why: /: lsc would load ts-morph from .*, outside the folder\./ },
  { name: "no lockfile", reason: 12, shape: { lock: "missing" }, why: /: its package-lock\.json isn't there, so/ },
  { name: "a lockfile that is a folder", reason: 13, shape: { lock: "dir" }, why: /: its package-lock\.json isn't a file of at most \d+ bytes it can read/ },
  { name: "another lockfile", reason: 14, shape: { lock: "other" }, why: /: its package-lock\.json has SHA-256 [0-9a-f]{64}, not [0-9a-f]{64}, the lockfile PDD Kit pins/ },
];

test("each fact that is wrong, alone, is refused by exactly the one reason it gives, in the words lscPackage gave before, and the pinned package is taken", () => {
  const root = realpathSync(temporary("pdd-kit-lsc-package-rules-"));
  try {
    const pinned = lay(root, "pinned", {});
    assert.deepEqual(lscPackage(lscPin.version, pinned), oldLscPackage(lscPin.version, pinned));
    assert.deepEqual([...new Set(ablations.map(ablation => ablation.reason))].sort((x, y) => x - y), Array.from({ length: 14 }, (_, at) => at + 1), "every outcome but taking the package");
    // On Windows, where laying out folders is slow, one variant of each outcome.
    const each = process.platform === "win32" ? ablations.filter((ablation, at) => ablations.findIndex(other => other.reason === ablation.reason) === at) : ablations;
    for (const [at, ablation] of each.entries()) {
      const root2 = join(root, `case-${at}`);
      mkdirSync(root2);
      const folder = lay(root2, "lemmascript", ablation.shape);
      const now = answer(() => lscPackage(lscPin.version, folder));
      const before = answer(() => oldLscPackage(lscPin.version, folder));
      assert.deepEqual(now, before, ablation.name);
      assert.ok("error" in now, `${ablation.name}: refused`);
      assert.match(now.error!, ablation.why, ablation.name);
      assert.equal(now.error!.split("isn't installed as PDD Kit installs it in").length, 2, `${ablation.name}: one reason`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("lscPackage decides as it did before on folders drawn from a fixed seed, several facts wrong at once included", () => {
  const draw = seeded(1211);
  const root = realpathSync(temporary("pdd-kit-lsc-package-draws-"));
  const pick = <T>(xs: readonly T[]) => xs[draw(xs.length)]!;
  const names: unknown[] = ["lemmascript", "lemmascript-fork", 5, null];
  const versions: unknown[] = [lscPin.version, "0.6.5", 0.619, undefined];
  const bins: unknown[] = [{ lsc: "tools/dist/lsc.js" }, "tools/dist/lsc.js", { other: "x" }, { lsc: "../ts-morph/index.js" }, null, ["tools/dist/lsc.js"], "", { lsc: "tools/dist" }];
  const draws = process.platform === "win32" ? 40 : 300;
  try {
    for (let k = 0; k < draws; k++) {
      const shape: Shape = {
        pkg: pick(["dir", "dir", "dir", "missing", "outside"] as const),
        manifest: pick([manifest({ name: pick(names), version: pick(versions), bin: pick(bins) }), manifest({}), manifest({}), undefined, "{"]),
        entry: pick(["file", "file", "file", "missing", "dir"] as const),
        morph: pick(["inside", "inside", "inside", "missing", "above"] as const),
        lock: pick(["pinned", "pinned", "pinned", "other", "missing", "dir"] as const),
      };
      const at = join(root, `draw-${k}`);
      mkdirSync(at);
      const folder = lay(at, "lemmascript", shape);
      assert.deepEqual(answer(() => lscPackage(lscPin.version, folder)), answer(() => oldLscPackage(lscPin.version, folder)), JSON.stringify(shape));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
