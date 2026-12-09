// A stand-in for pal-csharp's palcs: one compilation of the .cs files it is given. For each file it writes what
// `<file>.palcs.json` scripts into -o: one Pulse module per member ({ module, fst, lines }), with the C# lines each
// came from in line_map.json and source_range_info.json, and the file's diagnostics ({ severity, code, message, line })
// in diagnostics.json, as palcs does. It exits 1 when any diagnostic is an error, else 0, so [Admit] (PALCS0900) and
// Pal.Assume (PALCS0902) warnings leave it at 0. A script with `crash` makes it exit 3 having written nothing. It
// appends its argv to FAKE_PALCS_LOG when that is set.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
if (process.env.FAKE_PALCS_LOG) appendFileSync(process.env.FAKE_PALCS_LOG, `${JSON.stringify(args)}\n`);
const out = args[args.indexOf("-o") + 1];
const files = args.filter((arg, index) => arg.endsWith(".cs") && args[index - 1] !== "-o");
const scripts = files.map(file => [file, existsSync(`${file}.palcs.json`) ? JSON.parse(readFileSync(`${file}.palcs.json`, "utf8")) : {}]);
if (scripts.some(([, script]) => script.crash)) {
  process.stderr.write("Unhandled exception. System.NullReferenceException\n");
  process.exit(3);
}
mkdirSync(out, { recursive: true });
const diagnostics = [];
const ranges = [];
const lines = [];
for (const [file, script] of scripts) {
  for (const module of script.modules ?? []) {
    writeFileSync(join(out, `${module.module}.fst`), module.fst);
    const at = line => ({ file, range: { start: { line: line - 1, character: 0 }, end: { line: line - 1, character: 1 } } });
    ranges.push({ module: module.module, file: `${module.module}.fst`, construct: module.module.toLowerCase(), source: at(module.lines[0]) });
    lines.push({ file: `${module.module}.fst`, fallback: at(module.lines[0]), lines: module.lines.map((line, index) => ({ line: 30 + index, source: at(line) })) });
  }
  for (const diagnostic of script.diagnostics ?? []) diagnostics.push({ severity: diagnostic.severity, code: diagnostic.code, message: diagnostic.message, file, range: { start: { line: diagnostic.line - 1, character: 0 }, end: { line: diagnostic.line - 1, character: 1 } } });
}
const errors = diagnostics.filter(diagnostic => diagnostic.severity === "error");
writeFileSync(join(out, "diagnostics.json"), JSON.stringify(diagnostics, null, 2));
writeFileSync(join(out, "source_range_info.json"), JSON.stringify(ranges, null, 2));
writeFileSync(join(out, "line_map.json"), JSON.stringify(lines, null, 2));
writeFileSync(join(out, "TranslationErrors.fst"), `module TranslationErrors\n${errors.length ? "let _ = assert False\n" : ""}`);
process.stderr.write(`palcs: ${ranges.length} module(s), ${errors.length} error(s)\n`);
process.exit(errors.length ? 1 : 0);
