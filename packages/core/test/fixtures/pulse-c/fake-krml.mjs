// A stand-in for KaRaMeL's krml. `-version` prints the pinned build's line, or FAKE_KRML_VERSION, and `-locate-krmllib`
// prints FAKE_KRMLLIB, the krmllib directory the real krml reports using. Otherwise it runs in a work directory: `-bundle M=*` names the program, `M.krml` is Custard's output
// (here the Pulse source the fake fstar.exe copied) and `-tmpdir out` the output directory. It writes out/M.c and
// out/M.h with a header that records its invocation, as KaRaMeL does, and a C function per `fn` of the source, so what
// it writes follows the rewrite. It appends its argv to FAKE_KRML_LOG when that is set.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
if (process.env.FAKE_KRML_LOG) appendFileSync(process.env.FAKE_KRML_LOG, `${JSON.stringify(args)}\n`);
if (args[0] === "-locate-krmllib") {
  process.stdout.write(`${process.env.FAKE_KRMLLIB}\n`);
  process.exit(0);
}
if (args[0] === "-version") {
  process.stdout.write(process.env.FAKE_KRML_VERSION ?? "KaRaMeL version: 98ffca53b25c8ac50f303dae87c083de65cc1db8\n");
  process.exit(0);
}
const bundle = args[args.indexOf("-bundle") + 1].split("=")[0];
const out = args[args.indexOf("-tmpdir") + 1];
const input = readFileSync(args.find(arg => arg.endsWith(".krml")), "utf8");
const functions = [...input.matchAll(/^fn ([a-z_][A-Za-z0-9_]*)/gm)].map(match => match[1]);
const header = `/*\n  KaRaMeL invocation: krml ${args.join(" ")}\n */\n`;
mkdirSync(out, { recursive: true });
writeFileSync(join(out, `${bundle}.h`), `${header}#ifndef ${bundle}_H\n#define ${bundle}_H\n${functions.map(name => `int ${bundle}_${name}(int x);\n`).join("")}#endif\n`);
writeFileSync(join(out, `${bundle}.c`), `${header}#include "${bundle}.h"\n${functions.map(name => `int ${bundle}_${name}(int x) { return x + 1; }\n`).join("")}`);
