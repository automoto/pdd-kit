/**
 * Regenerates the nm readers' corpus: each fixture compiled for each object format by the compilers this host has, and
 * listed by each nm that reads the format (`nm -P` for ELF and COFF, `nm -m` for Mach-O), with the tools' versions in
 * manifest.json. Run it after a change to a fixture or a reader's format table, on a host with gcc, g++, clang, GNU nm,
 * llvm-nm and MinGW-w64's x86_64-w64-mingw32-gcc:
 *
 *   node tests/fixtures/readers/nm/generate.ts
 *
 * The listings are what each nm printed, unedited; tests/readers-nm.test.ts reads them with pdd-kit's readers and checks
 * each symbol's class against what the fixture's C says it is.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));

/** Each object the corpus holds: the fixture, the compiler and its target, and the format of the object it makes. */
const objects: { source: string; compiler: string; target?: string; format: "elf" | "coff" | "macho" }[] = [
  { source: "symbols.c", compiler: "gcc", format: "elf" },
  { source: "ifunc.c", compiler: "gcc", format: "elf" },
  { source: "unique.cpp", compiler: "g++", format: "elf" },
  { source: "symbols.c", compiler: "clang", target: "x86_64-linux-gnu", format: "elf" },
  { source: "symbols.c", compiler: "clang", target: "aarch64-linux-gnu", format: "elf" },
  { source: "ifunc.c", compiler: "clang", target: "x86_64-linux-gnu", format: "elf" },
  { source: "symbols.c", compiler: "clang", target: "x86_64-w64-mingw32", format: "coff" },
  // gcc's own COFF, as the Windows runners' MinGW gcc writes it: a function record beside each function's symbol.
  { source: "symbols.c", compiler: "gcc", target: "x86_64-w64-mingw32", format: "coff" },
  { source: "symbols.c", compiler: "clang", target: "i686-w64-mingw32", format: "coff" },
  { source: "symbols.c", compiler: "clang", target: "aarch64-w64-mingw32", format: "coff" },
  { source: "symbols.c", compiler: "clang", target: "arm64-apple-macos11", format: "macho" },
  { source: "symbols.c", compiler: "clang", target: "x86_64-apple-macos11", format: "macho" },
];

/** Each nm, the formats it reads, and the flag the trust account lists each with. */
const nms: { nm: string; reads: Record<string, "-P" | "-m"> }[] = [
  { nm: "nm", reads: { elf: "-P", coff: "-P" } },
  { nm: "llvm-nm", reads: { elf: "-P", coff: "-P", macho: "-m" } },
];

const attempt = (argv: string[], cwd: string) => spawnSync(argv[0]!, argv.slice(1), { cwd, encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
const run = (argv: string[], cwd: string) => {
  const ran = attempt(argv, cwd);
  if (ran.status !== 0) throw new Error(`${argv.join(" ")} exits ${ran.status}: ${ran.stderr}`);
  return ran.stdout;
};
// The line with a dotted version, or the first line: Ubuntu's MinGW-w64 gcc names its version only as 13-posix.
const version = (tool: string) => {
  const lines = run([tool, "--version"], here).split("\n");
  return (lines.find(line => /\d+\.\d+/.test(line)) ?? lines[0]!).trim();
};

const dir = await mkdtemp(join(tmpdir(), "pdd-kit-nm-corpus-"));
try {
  for (const old of await readdir(here)) if (old.endsWith(".txt")) await rm(join(here, old));
  const listings: Record<string, unknown>[] = [];
  /** The objects an nm can't read, as GNU nm built for one host reads no other architecture's COFF. */
  const unreadable: Record<string, unknown>[] = [];
  for (const object of objects) {
    const stem = `${object.source.replace(/\.\w+$/, "")}.${object.compiler}${object.target ? `.${object.target}` : ""}`;
    const output = join(dir, `${stem}.o`);
    // clang takes its target as a flag; a gcc builds for one target, named by its program's prefix.
    const compiler = object.compiler === "gcc" && object.target ? `${object.target}-gcc` : object.compiler;
    run([compiler, ...object.target && object.compiler === "clang" ? [`--target=${object.target}`] : [], "-c", "-O0", "-fno-common", join(here, object.source), "-o", output], dir);
    for (const { nm, reads } of nms) {
      const flag = reads[object.format];
      if (flag === undefined) continue;
      const listed = attempt([nm, flag, output], dir);
      if (listed.status !== 0) {
        unreadable.push({ object: `${stem}.o`, nm, why: listed.stderr.trim().replace(output, `${stem}.o`) });
        continue;
      }
      const listing = listed.stdout;
      const file = `${stem}.${nm}.txt`;
      await writeFile(join(here, file), listing);
      listings.push({ file, source: object.source, compiler: object.compiler, ...object.target ? { target: object.target } : {}, format: object.format, nm, flag, sha256: createHash("sha256").update(listing).digest("hex") });
    }
  }
  const tools = Object.fromEntries(["gcc", "x86_64-w64-mingw32-gcc", "g++", "clang", "nm", "llvm-nm"].map(tool => [tool, version(tool)]));
  await writeFile(join(here, "manifest.json"), `${JSON.stringify({ tools, listings, unreadable }, null, 2)}\n`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
