import { dirname, join } from "node:path";

import { shellQuote } from "../../workflows/lib/processes.ts";
import { pulseLibraries } from "../fstar-kit/index.ts";
import { crosscheckCommand } from "../layout.ts";
import type { Command, Unit } from "../types.ts";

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

/** F*'s Custard extraction of `module`'s checked file to KaRaMeL's input, the way KaRaMeL's own Pulse regression suite runs it (test/pulse/test.mk). */
const custardArguments = (module: string, cacheDir: string, includes: readonly string[], out: string) => [
    "--cache_dir", cacheDir, "--already_cached", pulseLibraries.join(","), ...includes.flatMap(dir => ["--include", dir]),
    "--codegen", "KrmlC", "--custard_split", "--custard_entry_module", module, join(cacheDir, `${module}.fst.checked`), "-o", out,
];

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
            `m=${module}`,
            'w="$(mktemp -d)"',
            "trap 'rm -rf \"$w\"' EXIT",
            `fstar.exe --cache_checked_modules --cache_dir "$w/cache" --already_cached ${libraries} --include . "$m.fst"`,
            `fstar.exe ${custardArguments("$m", "$w/cache", ["."], "$w/$m.krml").map(word => word.startsWith("$") ? `"${word}"` : shellQuote(word)).join(" ")}`,
            `(cd "$w" && krml ${karamelArguments("$m").map(word => word.includes("$m") ? `"${word}"` : shellQuote(word)).join(" ")})`,
            'rm -f ./*.c ./*.h',
            'cp "$w"/out/*.c "$w"/out/*.h .',
        ].join("\n")],
        cwd: extractionFolder(unit),
    };
}

/** The command that runs the original C of a unit for differential testing: the `run_original` of the crosscheck harness beside its rewrite. */
export const referenceCommand = (unit: Pick<Unit, "name" | "files">): Command => crosscheckCommand("run_original", join(extractionFolder(unit), "crosscheck"), `crosscheck/${unit.name}`);
