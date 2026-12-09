// A stand-in for fstar.exe. `--version` prints the pinned release's lines, or FAKE_FSTAR_VERSION's first line. Given a
// module file, it prints F*'s verdict line, as F* does: "Verified module: M" for a .fst and "Verified i'face (or
// impl+i'face): M" for a .fsti. Like F* under --report_assumes warn, it reports each top-level `assume Name :` as JSON
// warning 335 "Admitting a top-level assumption M.Name", and it reports what a file scripts in comments:
// `(* fake-fstar: 335 <text> *)` and `(* fake-fstar: 296 <text> *)` as warnings at that line, and `(* fake-fstar: error
// <text> *)` or a `let _ = assert False` as an error with exit 1. With `--codegen KrmlC` it stands in for Custard. It fails the same way when it inherits FSTAR_LIB,
// OTHERFLAGS or ADMIT, which a gate must never pass it, appends its argv to FAKE_FSTAR_LOG when that is set, and the
// names of the environment variables it inherited to FAKE_FSTAR_ENV_LOG, so a test can see that none could redirect a solver.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

const args = process.argv.slice(2);
if (process.env.FAKE_FSTAR_LOG) appendFileSync(process.env.FAKE_FSTAR_LOG, `${JSON.stringify(args)}\n`);
if (process.env.FAKE_FSTAR_ENV_LOG) appendFileSync(process.env.FAKE_FSTAR_ENV_LOG, `${JSON.stringify(Object.keys(process.env))}\n`);
if (args[0] === "--version") {
  process.stdout.write(process.env.FAKE_FSTAR_VERSION ?? "F* 2026.10.25\nplatform=Linux_x86_64\ncommit=362e792b3aa882f1766b95c7450e3fe63081163d\n");
  process.exit(0);
}
// Custard: `--codegen KrmlC … --custard_entry_module M <cache>/M.fst.checked -o <out>` writes KaRaMeL's input, here the
// entry module's source from the include directory, so what KaRaMeL extracts follows the rewrite.
if (args.includes("--codegen")) {
  const entry = args[args.indexOf("--custard_entry_module") + 1];
  const includes = args.flatMap((arg, index) => arg === "--include" ? [args[index + 1]] : []);
  const source = includes.map(dir => `${dir}/${entry}.fst`).find(path => existsSync(path));
  if (!source) {
    process.stderr.write(`no ${entry}.fst on the include path\n`);
    process.exit(1);
  }
  writeFileSync(args[args.indexOf("-o") + 1], readFileSync(source, "utf8"));
  process.stdout.write(`Verified module: ${entry}\nAll verification conditions discharged successfully\n`);
  process.exit(0);
}
const file = args.at(-1);
const module = basename(file).replace(/\.fsti?$/, "");
const message = (level, number, text, line) => JSON.stringify({ msg: [text], level, range: { def: { file_name: file, start_pos: { line, col: 0 }, end_pos: { line, col: 1 } }, use: { file_name: file, start_pos: { line, col: 0 }, end_pos: { line, col: 1 } } }, number, ctx: [] });
const swapped = ["FSTAR_LIB", "OTHERFLAGS", "ADMIT"].filter(name => process.env[name] !== undefined);
if (swapped.length) {
  process.stderr.write(`${message("Error", 1, `fake fstar.exe inherited ${swapped.join(", ")}`, 1)}\n`);
  process.exit(1);
}
let failed = false;
readFileSync(file, "utf8").split("\n").forEach((text, index) => {
  const line = index + 1;
  const assumed = /^assume ([A-Za-z_][A-Za-z0-9_']*) :/.exec(text);
  if (assumed) process.stderr.write(`${message("Warning", 335, `Admitting a top-level assumption ${module}.${assumed[1]}`, line)}\n`);
  const scripted = /\(\* fake-fstar: (335|296|error) (.*) \*\)/.exec(text);
  if (scripted) {
    failed ||= scripted[1] === "error";
    process.stderr.write(`${message(scripted[1] === "error" ? "Error" : "Warning", scripted[1] === "error" ? 19 : Number(scripted[1]), scripted[2], line)}\n`);
  }
  if (text.trim() === "let _ = assert False") {
    failed = true;
    process.stderr.write(`${message("Error", 19, "Assertion failed", line)}\n`);
  }
});
if (failed) process.exit(1);
process.stdout.write(`${file.endsWith(".fsti") ? "Verified i'face (or impl+i'face)" : "Verified module"}: ${module}\nAll verification conditions discharged successfully\n`);
