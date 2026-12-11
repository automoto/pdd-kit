import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * The native module makes the install lock's Windows calls through the natives kernel's `JobSystem` trait, whose
 * method contracts the kernel's proofs rely on. Verus checks the kernel, not the native module's implementation of the
 * trait, so each method of that implementation carries a `// TRUSTED:` reason that names the call it makes and assumes
 * exactly the clauses of the method's contract: the `// Note:` text above each of them, or "Assumes no clause." when it
 * has none. This test holds the two files to that.
 */

const root = join(import.meta.dirname, "..");
const kernelFile = join(root, "packages/natives/kernel/src/install_lock.rs");
const nativeFile = join(root, "packages/natives/src/install_lock.rs");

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

/** The exec methods of `pub trait JobSystem` in the kernel's source `kernel`. */
export function traitMethods(kernel: string): TraitMethod[] {
  const lines = block(kernel, /^pub trait JobSystem \{/);
  assert.ok(lines, "the kernel has no `pub trait JobSystem`");
  const methods: TraitMethod[] = [];
  for (let index = 0; index < lines.length; index++) {
    const head = /^\s*fn ([a-z_][a-z0-9_]*)\(/.exec(lines[index]!);
    if (!head) continue;
    let doc = index - 1;
    while (doc >= 0 && /^\s*\/\/\//.test(lines[doc]!)) doc--;
    const call = /^\s*\/\/\/\s*([A-Za-z]+)/.exec(lines[doc + 1] ?? "")?.[1] ?? "";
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

/** The methods of `impl JobSystem for` in the native module's source `native`, each with the comment directly above it. */
export function implMethods(native: string): { name: string; reason: string }[] {
  const lines = block(native, /^\s*impl JobSystem for \w+ \{/);
  assert.ok(lines, "the native module has no `impl JobSystem for`");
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

/** What the native module's implementation lacks against the kernel's trait: one line for each problem. */
export function problems(kernel: string, native: string): string[] {
  const wanted = traitMethods(kernel);
  const given = implMethods(native);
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

const kernel = readFileSync(kernelFile, "utf8");
const native = readFileSync(nativeFile, "utf8");

test("each method of the native module's JobSystem names its call and assumes exactly its contract's clauses", () => {
  const methods = traitMethods(kernel);
  assert.ok(methods.length >= 10, `the trait has ${methods.length} exec methods`);
  assert.deepEqual(methods.find(method => method.name === "open_job"), {
    name: "open_job",
    call: "OpenJobObjectW",
    notes: ["Windows answers ERROR_FILE_NOT_FOUND only when no job has the name."],
  });
  assert.deepEqual(problems(kernel, native), []);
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
