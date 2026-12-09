import { test } from "node:test";

import { guardRule, plantedViolation } from "./support/guard.ts";
import { PI1, PI2, PI3, PI4, pathIdentityRules } from "./path-identity.rules.ts";

const allowlist = new URL("./path-identity.allow.json", import.meta.url);

for (const rule of pathIdentityRules) guardRule(rule, allowlist);

test("PI-1 finds every way Node's realpath is reached outside the door, and only the system's own lookup inside it", () => {
  plantedViolation(PI1, {
    "src/backends/planted.ts": [
      `import { realpathSync, realpath as followed, promises } from "node:fs";`,
      `import * as fs from "node:fs";`,
      `import { realpath } from "node:fs/promises";`,
      `export const a = (p: string) => realpathSync(p);`,
      `export const b = (p: string) => realpathSync.native(p);`,
      `export const c = (p: string) => realpath(p);`,
      `export const d = (p: string) => fs.realpathSync(p);`,
      `export const e = (p: string) => promises.realpath(p);`,
      `export const f = (p: string, done: () => void) => followed(p, done);`,
      `export const g = [realpathSync].length;`,
    ].join("\n"),
  }, 7);
  plantedViolation(PI1, {
    "src/workflows/lib/repository-paths.ts": [
      `import { realpathSync } from "node:fs";`,
      `import { realpath } from "node:fs/promises";`,
      `export const a = (p: string) => realpathSync.native(p);`,
      `export const b = (p: string) => realpath(p);`,
      `export const c = (p: string) => realpathSync(p);`,
    ].join("\n"),
  }, 1);
  plantedViolation(PI1, {
    "src/backends/own.ts": `const realpathSync = (p: string) => p;\nexport const a = (p: string) => realpathSync(p);\n`,
  }, 0);
});

test("PI-2 finds containment decided on a path's first characters", () => {
  plantedViolation(PI2, {
    "src/backends/planted.ts": [
      `import { relative, sep } from "node:path";`,
      `export const a = (f: string, p: string) => relative(f, p).startsWith("..");`,
      `export const b = (r: string) => r.split(sep)[0] === "..";`,
      `export const c = (r: string) => r.includes("..");`,
      `export const d = (r: string) => r.startsWith(\`..\${sep}\`);`,
      `export const e = (r: string) => r.indexOf("../") === 0;`,
      `export const fine = (r: string) => r.startsWith(".");`,
    ].join("\n"),
  }, 5);
});

test("PI-3 finds collections of files keyed by anything but one spelling per file, where checks count them", () => {
  plantedViolation(PI3, {
    "src/backends/planted.ts": [
      `type RealPath = string & { readonly pathIdentity: "real" };`,
      `type RepoPath = string & { readonly pathIdentity: "repository" };`,
      `type LexicalPath = string & { readonly pathIdentity: "lexical" };`,
      `type Named = string & { readonly named: true };`,
      `export function f(inputs: string[], specFiles: ReadonlySet<string>, keyed: Set<RepoPath>, writtenPaths: Set<LexicalPath>) {`,
      `  const seenPaths = new Set<string>();`,
      `  const byFile = new Map<string, number>();`,
      `  const asWrittenFiles = new Set<LexicalPath>();`,
      `  const namedFiles = new Map<Named, number>();`,
      `  const fine = new Set<number>();`,
      `  const names = new Set(inputs);`,
      `  const oneSpelling = new Set<RepoPath>();`,
      `  const realFiles = new Map<RealPath, number>();`,
      `  const shownFiles = new Set<RepoPath | LexicalPath>();`,
      `  const anyKeyFiles = new Set<string | number>();`,
      `  const mixedIdentityFiles = new Map<RealPath | RepoPath, number>();`,
      `  const realOrNone = new Set<RealPath | undefined>();`,
      `  return { seenPaths, byFile, asWrittenFiles, namedFiles, fine, names, specFiles, keyed, writtenPaths, oneSpelling, realFiles, shownFiles, anyKeyFiles, mixedIdentityFiles, realOrNone };`,
      `}`,
    ].join("\n"),
    "src/tools/elsewhere.ts": `export const files = new Set<string>();\n`,
  }, 9);
});

test("PI-4 finds separators split, joined or rewritten outside the door", () => {
  plantedViolation(PI4, {
    "src/backends/planted.ts": [
      `import { posix, sep, win32 } from "node:path";`,
      `import * as path from "node:path";`,
      `export const a = (p: string) => p.split(sep).join("/");`,
      `export const b = (p: string) => p.replace(/\\\\/g, "/");`,
      `export const c = (p: string) => p.replaceAll("\\\\", "/");`,
      `export const d = (p: string) => p.split(path.sep);`,
      `export const e = (p: string[]) => p.join(win32.sep);`,
      `export const f = (p: string) => p.split(/[\\\\/]/);`,
      `export const fine = (p: string) => p.split(posix.sep).join("/") + p.replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&");`,
    ].join("\n"),
  }, 6);
});
