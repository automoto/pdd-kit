import { dirname, join } from "node:path";

import { sh } from "../../shell-lines.ts";
import { pulseLibraries } from "../fstar-kit/index.ts";
import { crosscheckCommand } from "../layout.ts";
import type { Command, Unit } from "../types.ts";
import { releaseShell } from "./archives.ts";

/**
 * Where an extraction unit's Pulse rewrite lives, and the C KaRaMeL extracted from it is committed: a folder named by its
 * module beside the unit's original C, `<folder of its first .c file>/<Module>/`, so the rewrite sits beside the C it
 * produces and never overwrites a file of the user's.
 */
export function extractionFolder(unit: Pick<Unit, "name" | "files">): string {
    const c = unit.files.find(file => file.endsWith(".c")) ?? unit.files[0] ?? ".";
    return join(dirname(c), extractionModule(unit));
}

/** The F* module a unit's Pulse rewrite is: the unit's name with every character F* doesn't allow in a module name made `_`, capitalized. */
export function extractionModule(unit: Pick<Unit, "name">): string {
    const name = [...unit.name].map(character => /[A-Za-z0-9_]/.test(character) ? character : "_").join("");
    return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}

/** KaRaMeL's arguments, run in a work directory beside `<module>.krml`: every warning fatal, one C file and header for the whole program, written to out/. The extracted files' header records them, so they must not vary. */
export const karamelArguments = (module: string) => ["-warn-error", "@1..28", "-skip-makefiles", "-skip-compilation", "-bundle", `${module}=*`, "-skip-linking", `${module}.krml`, "-tmpdir", "out"];

/**
 * The command that writes an extraction unit's committed C: check the Pulse rewrite, extract it with Custard, run
 * KaRaMeL on it in a scratch directory, then copy the C and header beside it, in the unit's extraction folder. Run again on the same
 * rewrite it writes the same bytes, so a diff of the committed C against a fresh extraction shows a hand edit.
 */
export function extractorCommand(unit: Pick<Unit, "name" | "files">): Command {
    const module = extractionModule(unit);
    const libraries = pulseLibraries.join(",");
    return {
        argv: ["sh", "-c", [
            "set -eu",
            ...releaseShell,
            sh`m=${module}`.text,
            'w="$(mktemp -d)"',
            "trap 'rm -rf \"$w\"' EXIT",
            sh`"$fstar" --cache_checked_modules --cache_dir "$w/cache" --already_cached ${libraries} --include . "$m.fst"`.text,
            sh`"$fstar" --cache_dir "$w/cache" --already_cached ${libraries} --include . --codegen KrmlC --custard_split --custard_entry_module "$m" "$w/cache/$m.fst.checked" -o "$w/$m.krml"`.text,
            sh`(cd "$w" && "$krml" ${karamelArguments(module).map(sh.arg)})`.text,
            'rm -f ./*.c ./*.h',
            'cp "$w"/out/*.c "$w"/out/*.h .',
        ].join("\n")],
        cwd: extractionFolder(unit),
    };
}

/** The command that runs the original C of a unit for differential testing: the `run_original` of the crosscheck harness beside its rewrite. */
export const referenceCommand = (unit: Pick<Unit, "name" | "files">): Command => crosscheckCommand("run_original", join(extractionFolder(unit), "crosscheck"), `crosscheck/${unit.name}`);
