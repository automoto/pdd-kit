import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * The native module makes the install lock's and the commands' job calls on Windows, and a contained walk's file-system
 * calls, through the natives kernel's `JobSystem`, `CommandJobSystem` and `FolderSystem` traits, whose method contracts
 * the kernel's proofs rely on. Verus checks the kernel,
 * not the native module's implementations of the traits, so each method of an implementation carries a `// TRUSTED:`
 * reason that names the call it makes and assumes exactly the clauses of the method's contract: the `// Note:` text
 * above each of them, or "Assumes no clause." when it has none. This test holds each pair of files to that.
 */

const root = join(import.meta.dirname, "..");
/**
 * Each trait the native module implements: its name, the kernel file that declares it, the native file that implements
 * it, and how many exec methods the trait declares, so a reading that misses one is caught.
 */
const traits = [
  { name: "JobSystem", kernel: "packages/natives/kernel/src/install_lock.rs", native: "packages/natives/src/install_lock.rs", methods: 11 },
  { name: "CommandJobSystem", kernel: "packages/natives/kernel/src/process_job.rs", native: "packages/natives/src/process_job.rs", methods: 10 },
  { name: "FolderSystem", kernel: "packages/natives/kernel/src/walk.rs", native: "packages/natives/src/contained.rs", methods: 3 },
];

/** One exec method of the trait: its name, the call its doc names first, and the text of each of its clauses' notes. */
type TraitMethod = { name: string; call: string; notes: string[] };

/** Text with its runs of white space made one space. */
const flat = (text: string) => text.replace(/\s+/g, " ").trim();

/** The lines of the block that `head` opens in `text`, up to the line that closes it at the head's own indentation. */
function block(text: string, head: RegExp): string[] | undefined {
  const lines = text.split("\n");
  const start = lines.findIndex(line => head.test(line));
  if (start < 0) return undefined;
  const indent = /^\s*/.exec(lines[start]!)![0];
  const end = lines.findIndex((line, index) => index > start && line === `${indent}}`);
  return end < 0 ? undefined : lines.slice(start + 1, end);
}

/** The exec methods of `pub trait <name>` in the kernel's source `kernel`. */
export function traitMethods(kernel: string, name = "JobSystem"): TraitMethod[] {
  const lines = block(kernel, new RegExp(`^pub trait ${name} \\{`));
  assert.ok(lines, `the kernel has no \`pub trait ${name}\``);
  const methods: TraitMethod[] = [];
  for (let index = 0; index < lines.length; index++) {
    const head = /^\s*fn ([a-z_][a-z0-9_]*)\(/.exec(lines[index]!);
    if (!head) continue;
    let doc = index - 1;
    while (doc >= 0 && /^\s*\/\/\//.test(lines[doc]!)) doc--;
    const call = /^\s*\/\/\/\s*([A-Za-z_][A-Za-z0-9_]*)/.exec(lines[doc + 1] ?? "")?.[1] ?? "";
    const notes: string[] = [];
    let at = index;
    for (; !/;\s*$/.test(lines[at]!); at++) {
      const note = /^\s*\/\/ Note: (.*)$/.exec(lines[at]!);
      if (note) notes.push(flat(note[1]!));
    }
    methods.push({ name: head[1]!, call, notes });
    index = at;
  }
  return methods;
}

/** The methods of `impl <name> for` in the native module's source `native`, each with the comment directly above it. */
export function implMethods(native: string, name = "JobSystem"): { name: string; reason: string }[] {
  const lines = block(native, new RegExp(`^\\s*impl ${name} for \\w+ \\{`));
  assert.ok(lines, `the native module has no \`impl ${name} for\``);
  const methods: { name: string; reason: string }[] = [];
  for (let index = 0; index < lines.length; index++) {
    const head = /^\s*fn ([a-z_][a-z0-9_]*)\(/.exec(lines[index]!);
    if (!head) continue;
    let comment = index - 1;
    while (comment >= 0 && /^\s*\/\//.test(lines[comment]!)) comment--;
    const reason = flat(lines.slice(comment + 1, index).map(line => line.replace(/^\s*\/\/\s?/, "")).join(" "));
    methods.push({ name: head[1]!, reason });
  }
  return methods;
}

/** What the native module's implementation of trait `name` lacks against the kernel's: one line for each problem. */
export function problems(kernel: string, native: string, name = "JobSystem"): string[] {
  const wanted = traitMethods(kernel, name);
  const given = implMethods(native, name);
  const found: string[] = [];
  for (const method of wanted) {
    const impl = given.find(entry => entry.name === method.name);
    if (!impl) {
      found.push(`${method.name}: the trait has it, and the native module's implementation doesn't`);
      continue;
    }
    if (!impl.reason.startsWith("TRUSTED:")) {
      found.push(`${method.name}: no // TRUSTED: reason directly above it`);
      continue;
    }
    if (method.call === "" || !impl.reason.includes(method.call)) found.push(`${method.name}: its TRUSTED reason doesn't name ${method.call || "the call its doc names"}`);
    const assumes = /Assumes(?::| no clause\.)(.*)$/.exec(impl.reason);
    const listed = assumes === null ? undefined : impl.reason.slice(assumes.index).startsWith("Assumes no clause.") ? "" : flat(assumes[1]!);
    const expected = method.notes.join(" ");
    if (listed === undefined) found.push(`${method.name}: its TRUSTED reason doesn't say what it assumes`);
    else if (listed !== expected) found.push(`${method.name}: its TRUSTED reason assumes "${listed}", not the contract's clauses "${expected}"`);
  }
  for (const impl of given) {
    if (!wanted.some(method => method.name === impl.name)) found.push(`${impl.name}: the native module implements it, and the trait has no such method`);
  }
  return found;
}

const kernel = readFileSync(join(root, traits[0]!.kernel), "utf8");
const native = readFileSync(join(root, traits[0]!.native), "utf8");

for (const trait of traits) {
  test(`each method of the native module's ${trait.name} names its call and assumes exactly its contract's clauses`, () => {
    const methods = traitMethods(readFileSync(join(root, trait.kernel), "utf8"), trait.name);
    assert.equal(methods.length, trait.methods, `the trait has ${methods.length} exec methods, not ${trait.methods}`);
    assert.deepEqual(problems(readFileSync(join(root, trait.kernel), "utf8"), readFileSync(join(root, trait.native), "utf8"), trait.name), []);
  });
}

test("the traits' methods are read with their calls and clauses", () => {
  assert.deepEqual(traitMethods(kernel).find(method => method.name === "open_job"), {
    name: "open_job",
    call: "OpenJobObjectW",
    notes: ["Windows answers ERROR_FILE_NOT_FOUND only when no job has the name."],
  });
  const commands = readFileSync(join(root, traits[1]!.kernel), "utf8");
  assert.deepEqual(traitMethods(commands, "CommandJobSystem").find(method => method.name === "assign"), {
    name: "assign",
    call: "AssignProcessToJobObject",
    notes: ["Once it succeeded, the job holds the process.", "Putting a process in a job changes no job's limits."],
  });
});

test("a method the trait gains without an implementation is reported", () => {
  const gained = kernel.replace("    /// CloseHandle of `handle`", "    /// TerminateJobObject of `job`.\n    fn end_all(&mut self, job: usize);\n\n    /// CloseHandle of `handle`");
  assert.deepEqual(problems(gained, native), ["end_all: the trait has it, and the native module's implementation doesn't"]);
});

test("a method of the implementation without a TRUSTED reason, or one the trait lacks, is reported", () => {
  const bare = native.replace(/ *\/\/ TRUSTED: CloseHandle[^\n]*\n/, "");
  assert.deepEqual(problems(kernel, bare), ["close: no // TRUSTED: reason directly above it"]);
  const extra = native.replace("        fn close(&mut self", "        // TRUSTED: TerminateJobObject. Assumes no clause.\n        fn end_all(&mut self, job: usize) {}\n\n        fn close(&mut self");
  assert.deepEqual(problems(kernel, extra).at(-1), "end_all: the native module implements it, and the trait has no such method");
});

test("a TRUSTED reason that drops, adds or names another call is reported", () => {
  const dropped = native.replace("Assumes: Windows says a process is in a job only when it is.", "Assumes no clause.");
  assert.deepEqual(problems(kernel, dropped), [`in_job: its TRUSTED reason assumes "", not the contract's clauses "Windows says a process is in a job only when it is."`]);
  const clause = kernel.replace("    fn active(&mut self, job: usize) -> (r: Result<u32, u32>);", "    fn active(&mut self, job: usize) -> (r: Result<u32, u32>)\n        ensures\n            // Note: a job counts only its live processes.\n            true,\n    ;");
  assert.deepEqual(problems(clause, native), [`active: its TRUSTED reason assumes "", not the contract's clauses "a job counts only its live processes."`]);
  const other = native.replace("// TRUSTED: CloseHandle of a handle", "// TRUSTED: DuplicateHandle of a handle");
  assert.deepEqual(problems(kernel, other), ["close: its TRUSTED reason doesn't name CloseHandle"]);
});

test("a gap in the commands' job trait is reported too", () => {
  const commands = readFileSync(join(root, traits[1]!.kernel), "utf8");
  const native = readFileSync(join(root, traits[1]!.native), "utf8");
  const gained = commands.replace("    /// CloseHandle of `handle`", "    /// GetQueuedCompletionStatus of `job`'s port.\n    fn wait_any(&mut self, job: usize);\n\n    /// CloseHandle of `handle`");
  assert.deepEqual(problems(gained, native, "CommandJobSystem"), ["wait_any: the trait has it, and the native module's implementation doesn't"]);
  const dropped = native.replace("Assumes: Once it\n        // succeeded, the job holds the process. Putting a process in a job changes no job's limits.", "Assumes: Once it\n        // succeeded, the job holds the process.");
  assert.deepEqual(problems(commands, dropped, "CommandJobSystem"), [`assign: its TRUSTED reason assumes "Once it succeeded, the job holds the process.", not the contract's clauses "Once it succeeded, the job holds the process. Putting a process in a job changes no job's limits."`]);
});
