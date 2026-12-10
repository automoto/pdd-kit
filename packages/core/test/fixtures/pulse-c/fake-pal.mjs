// A stand-in for PAL's `pal`: for each C file it translates, it writes what `<file>.pal.json` scripts for the run's
// mode (`permissive` with --palow-permissive, `only` with --only-function, else `normal`) into --outdir, the way PAL
// does: one .fst and .fsti per declaration, diagnostics.json, source_range_info.json and TranslationErrors.fst. It
// exits 0 even when it reports errors, as PAL does. A script's `gaps` are what Palow can't translate, each
// `[line, module, why]`: as PAL 5bff9b42 does (src/main.rs:384-421), the fake reports each as an error,
// "`<module>`: <why>", unless --palow-permissive is given, which leaves them as comments in the module only. It
// appends its argv to FAKE_PAL_LOG when that is set. A script with `crash` makes it exit 101 having written nothing, as a PAL panic does.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
if (process.env.FAKE_PAL_LOG) appendFileSync(process.env.FAKE_PAL_LOG, `${JSON.stringify(args)}\n`);
let out;
const files = [];
const only = [];
let permissive = false;
for (let index = 0; index < args.length; index++) {
  const arg = args[index];
  if (arg === "--outdir" || arg === "-o") out = args[++index];
  else if (arg === "-I" || arg === "-D") index++;
  else if (arg === "--only-function") only.push(args[++index]);
  else if (arg === "--palow-permissive") permissive = true;
  else files.push(arg);
}
mkdirSync(out, { recursive: true });
const diagnostics = {};
const modules = [];
for (const file of files) {
  const script = existsSync(`${file}.pal.json`) ? JSON.parse(readFileSync(`${file}.pal.json`, "utf8")) : { normal: { modules: [] } };
  if (script.crash) {
    process.stderr.write("thread 'main' panicked\n");
    process.exit(101);
  }
  const run = (permissive && script.permissive) || (only.length && script.only) || script.normal;
  for (const module of run.modules ?? []) {
    writeFileSync(join(out, `${module.module}.fst`), module.fst);
    if (module.fsti !== undefined) writeFileSync(join(out, `${module.module}.fsti`), module.fsti);
    modules.push({ fstFile: `${module.module}.fst`, declName: module.decl, file });
  }
  const reported = [...run.diagnostics ?? [], ...permissive ? [] : (script.gaps ?? []).map(([line, module, why]) => [line, `\`${module}\`: ${why}`])];
  if (reported.length) diagnostics[pathToFileURL(file).href] = reported.map(([line, message]) => ({ range: { start: { line: line - 1, character: 0 }, end: { line: line - 1, character: 1 } }, severity: 1, message }));
}
writeFileSync(join(out, "diagnostics.json"), JSON.stringify(diagnostics));
writeFileSync(join(out, "TranslationErrors.fst"), `module TranslationErrors\n${Object.keys(diagnostics).length ? "let _ = assert False\n" : ""}`);
writeFileSync(join(out, "source_range_info.json"), JSON.stringify({ sourceFiles: files.map(file => ({ uri: pathToFileURL(file).href, modules: modules.filter(module => module.file === file).map(({ fstFile, declName }) => ({ fstFile, declName })) })) }));
