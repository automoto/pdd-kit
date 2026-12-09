import type { BackendId, Command } from "./types.ts";

/**
 * The folder a model backend (TLA+) keeps its project in: `models/<backend id>`, models, specs, SPOTs and client
 * proofs together. An in-place backend (Verus, LemmaScript, PAL, pal-csharp) has no folder of its own: it proves the
 * user's code where it lives and keeps everything else in the user's crate or package too.
 */
export const modelRoot = (id: BackendId) => `models/${id}`;

/**
 * Where the earlier layout kept a backend's files, `verified/<backend id>`. A project that still has it is read and
 * verified there, but nothing new is created under it.
 */
export const legacyRoot = (id: BackendId) => `verified/${id}`;

/**
 * A shell snippet that sets `$d` to a model backend's folder: `models/<id>`, or the earlier `verified/<id>` when only that
 * one is there.
 */
export const modelFolderShell = (id: BackendId) => `d=${modelRoot(id)}; [ -d "$d" ] || [ ! -d ${legacyRoot(id)} ] || d=${legacyRoot(id)}`;

const shellWord = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/**
 * The command that runs one entry of a unit's crosscheck harness (`field` of its manifest.json, such as `run_model`), in
 * `folder`, or in `legacy`, where the earlier layout kept it, when only that one is there.
 */
export const crosscheckCommand = (field: string, folder: string, legacy: string): Command => ({
  argv: ["sh", "-c", [
    `d=${shellWord(folder)}; [ -d "$d" ] || [ ! -d ${shellWord(legacy)} ] || d=${shellWord(legacy)}`,
    'cd "$d"',
    `exec node -e ${shellWord(`const { ${field}: [command, ...args] } = JSON.parse(require('node:fs').readFileSync('manifest.json', 'utf8')); process.exit(require('node:child_process').spawnSync(command, args, { stdio: 'inherit' }).status ?? 1)`)}`,
  ].join("\n")],
});


/** Where an in-place backend's contract for a unit goes: on the function itself, in the unit's own source file. */
export const unitSource = "<the unit's own source file>";

/** An in-place backend's root: the crate, package, library or project the unit's code is in, by its placeholder (`<crate>`, `<package>`, ...). */
export const isUnitPackage = (root: string) => /^<[a-z]+>$/.test(root);
