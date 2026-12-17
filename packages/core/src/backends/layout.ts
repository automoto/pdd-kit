import { shQuote } from "../shell-words.ts";
import type { BackendId, Command } from "./types.ts";

export const modelSuffix = ".model";
export const modelRoot = `<owner>/<Unit>${modelSuffix}`;

/**
 * Where the earlier layout kept a backend's files, `verified/<backend id>`. A project that still has it is read and
 * verified there, but nothing new is created under it.
 */
export const legacyRoot = (id: BackendId) => `verified/${id}`;

export const crosscheckCommand = (field: string, folder: string, ...fallbacks: string[]): Command => ({
  argv: ["sh", "-c", [
    `for d in ${[folder, ...fallbacks].map(shQuote).join(" ")}; do [ -d "$d" ] && break; done`,
    'CDPATH= cd -- "$d" || exit 1',
    `exec node -e ${shQuote(`const { ${field}: [command, ...args] } = JSON.parse(require('node:fs').readFileSync('manifest.json', 'utf8')); process.exit(require('node:child_process').spawnSync(command, args, { stdio: 'inherit' }).status ?? 1)`)}`,
  ].join("\n")],
});

/** Where an in-place backend's contract for a unit goes: on the function itself, in the unit's own source file. */
export const unitSource = "<the unit's own source file>";

/** An in-place backend's root: the crate, package, library or project the unit's code is in, by its placeholder (`<crate>`, `<package>`, ...). */
export const isUnitPackage = (root: string) => /^<[a-z]+>$/.test(root);
