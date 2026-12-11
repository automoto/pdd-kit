import { mkdtemp, readFile, rm } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";

import { runProcess, shellQuote, tail } from "../../workflows/lib/processes.ts";
import { linkOnTheWay } from "../contained.ts";
import { containedWrites, NativeModuleMissing, type ContainedWrites } from "../contained-writes.ts";
import { ToolInstallStop } from "../install.ts";
import { UsageError } from "../tool-help.ts";
import { specModuleName } from "./account.ts";
import { bundleVersion } from "./environment.ts";
import { closingBracket } from "./rust-text-rules.ts";
import { maskRust } from "./rusttext.ts";
import { anyLine, manifestPlan, tableEnd, tableStart, withDeclaration, type LineTest } from "./scaffold-rules.ts";
import { pinnedVerus } from "./support.ts";
import { printedPath, printedTail } from "../../workflows/lib/printed-path.ts";

const quickTimeoutMs = 120_000;

/** The backend's check command, as a crate runs it. */
const check = ["cargo", "verus", "verify", "--fwd-verus-args-to", "roots"];

/** An empty verus! block, which the next task fills. */
const emptyVerus = "verus! {\n\n} // verus!\n";

/**
 * The lint table that keeps a plain build quiet about the cfgs verified code uses: `verus_only`, which `cargo verus new`
 * declares and the spec module is under, `verus_keep_ghost`, and `pdd_refute`, under which a refuted proof-oriented test
 * waits until the check turns it on.
 */
const lintLine = "unexpected_cfgs = { level = \"warn\", check-cfg = ['cfg(verus_only)', 'cfg(verus_keep_ghost)', 'cfg(pdd_refute, values(any()))'] }";

export type ScaffoldInput = { crate: string; name?: string };

/** A TOML table of `text`, split at `\n`: its header's line, and the line after its last (scaffold-rules.ts). */
function table(text: string, header: string): { lines: string[]; start: number; end: number } | undefined {
  const lines = text.split("\n");
  const start = tableStart(lines, header);
  return start < 0 ? undefined : { lines, start, end: tableEnd(lines, start) };
}

/** Whether a line of the table `found` passes `test` for `key`; false with no table. */
const tableHas = (found: ReturnType<typeof table>, test: LineTest, key: string, marks = "") =>
  found !== undefined && anyLine(found.lines, found.start + 1, found.end, test, key, marks);

/** `text` with `line` added as the first line of table `header`, or with the table appended when there is none. */
function addToTable(text: string, header: string, line: string): string {
  const found = table(text, header);
  if (found === undefined) return `${text.trimEnd()}\n\n[${header}]\n${line}\n`;
  const lines = found.lines;
  lines.splice(found.start + 1, 0, line);
  return lines.join("\n");
}

/**
 * The manifest with what Verus needs in place: the `vstd` dependency line the installed `cargo verus new` writes,
 * `verify = true` under `[package.metadata.verus]`, and the `cfg(verus_only)` lint. Each is added only when missing,
 * and `notes` says what it left for a person. What it adds and notes is `manifestPlan`'s, from what the manifest holds.
 */
export function manifestInPlace(text: string, vstdLine: string): { text: string; added: string[]; notes: string[] } {
  const metadata = table(text, "package.metadata.verus");
  const rust = table(text, "lints.rust");
  const plan = manifestPlan(
    tableHas(table(text, "dependencies"), "sets", "vstd", "=."),
    tableHas(metadata, "trueLine", "verify"),
    tableHas(metadata, "sets", "verify", "="),
    tableHas(table(text, "lints"), "true", "workspace"),
    rust !== undefined,
    tableHas(rust, "holds", "pdd_refute"),
    tableHas(rust, "sets", "unexpected_cfgs", "="),
  );
  let out = text;
  const added: string[] = [];
  const notes: string[] = [];
  if (plan.addVstd) {
    out = addToTable(out, "dependencies", vstdLine);
    added.push(`the dependency ${vstdLine}`);
  }
  if (plan.noteVerify) notes.push("[package.metadata.verus] sets verify to something other than true: Verus checks nothing in the crate until it is true");
  if (plan.addVerify) {
    out = addToTable(out, "package.metadata.verus", "verify = true");
    added.push("verify = true under [package.metadata.verus]");
  }
  if (plan.noteWorkspaceLints) notes.push(`the crate takes its lints from its workspace: add 'cfg(verus_only)', 'cfg(verus_keep_ghost)' and 'cfg(pdd_refute, values(any()))' to check-cfg of unexpected_cfgs under the workspace's [workspace.lints.rust], or a plain build warns about them`);
  if (plan.noteUnexpectedCfgs) notes.push("[lints.rust] already sets unexpected_cfgs: add 'cfg(verus_only)', 'cfg(verus_keep_ghost)' and 'cfg(pdd_refute, values(any()))' to its check-cfg, or a plain build warns about them");
  if (plan.addLint) {
    out = addToTable(out, "lints.rust", lintLine);
    added.push("the cfg lint for verus_only, verus_keep_ghost and pdd_refute under [lints.rust]");
  }
  return { text: out.endsWith("\n") ? out : `${out}\n`, added, notes };
}

/**
 * The crate root with `#[cfg(verus_only)] mod verus_specs;` after the doc comments and inner attributes it opens with,
 * read as rustc reads them (an inner attribute may run over several lines and hold brackets or strings), or nothing when
 * the root declares it already.
 */
export function rootWithSpecModule(text: string): string | undefined {
  const { code, comments } = maskRust(text);
  if (new RegExp(`\\bmod\\s+${specModuleName}\\s*;`).test(code)) return undefined;
  let at = 0;
  let header = 0;
  for (;;) {
    while (at < code.length && /\s/.test(code[at]!)) at++;
    const inner = /^#\s*!\s*\[/.exec(code.slice(at));
    if (!inner) break;
    at = closingBracket(code, at + inner[0].length - 1);
    header = at;
  }
  for (const comment of comments) if (comment.start < at && /^(?:\/\/!|\/\*!)/.test(comment.text)) header = Math.max(header, comment.end);
  return withDeclaration(text, header, `#[cfg(verus_only)]\nmod ${specModuleName};\n`);
}

/** Writes `text` to `path` unless something is there, and says so in `written`. */
async function create(files: ContainedWrites, path: string, text: string, written: string[]): Promise<boolean> {
  const made = await files.writeNew(path, text);
  if (made) written.push(path);
  return made;
}

/**
 * Sets up the crate at `crate` to be verified in place, adding only what is missing and changing nothing already there:
 * the manifest's `vstd`, `verify = true` and cfg lint ({@link manifestInPlace}), and the crate's one spec module,
 * `src/verus_specs.rs` beside its root, which the root declares `#[cfg(verus_only)] mod verus_specs;`. It writes nothing
 * else and nothing outside the crate: contracts sit on the functions, assumptions carry their TRUSTED comments, and the
 * proof-oriented tests sit with the crate's own tests. With no Cargo.toml at `crate`, it makes a new library crate there
 * from what `cargo verus new` writes. Then it runs the check command and prints what Verus said.
 */
export async function scaffoldCrate(input: ScaffoldInput, signal: AbortSignal): Promise<string> {
  const crate = resolve(input.crate);
  const manifest = join(crate, "Cargo.toml");
  // Nothing is read or written through a link the repository commits, on the way to any file scaffold may write.
  for (const path of [manifest, join(crate, ".gitignore"), join(crate, "src", "lib.rs"), join(crate, "src", "main.rs"), join(crate, "src", `${specModuleName}.rs`)]) {
    const linked = await linkOnTheWay(crate, path);
    if (linked !== undefined) throw new Error(`${linked.link} is a symbolic link. scaffold never writes a crate's files through a link, since a link in a repository can point anywhere: replace it with a real ${linked.folder ? "folder" : "file"}, then run this again. Nothing was written.`);
  }
  let files: ContainedWrites;
  try {
    files = await containedWrites(crate);
  } catch (error) {
    if (!(error instanceof NativeModuleMissing)) throw error;
    throw new Error(`scaffold needs PDD Kit's native module, which writes a crate's files through folder handles, so nothing was written.\n${error.message}`);
  }

  const env = process.env;
  const out: string[] = [];
  try {
    // What scaffold decides from, read through the folder handles it writes through, so a decision and its write see the same folder.
    const existing = (await files.read(manifest))?.text;
    const fresh = existing === undefined;
    if (fresh && input.name === undefined) throw new UsageError(`${printedPath(manifest)} doesn't exist: scaffold sets up an existing crate in place. Name the crate with --crate <dir>, or a new one with --crate <dir> --name <package>.`);
    const name = input.name ?? basename(crate);
    if (fresh && !/^[A-Za-z][A-Za-z0-9_-]*$/.test(name)) throw new UsageError(`"${printedPath(name)}" isn't a Cargo package name, so nothing was written: name it with --name.`);
    if (existing !== undefined && tableStart(existing.split("\n"), "package") < 0) throw new UsageError(`${printedPath(manifest)} is a workspace's manifest: name one of its member crates with --crate, so nothing was written.`);

    // The pinned Verus, found where pdd-kit looks for it or installed in its tools folder, first on PATH for `cargo verus`.
    let bundle: string;
    try {
      bundle = dirname(await pinnedVerus(crate, signal));
    } catch (error) {
      if (error instanceof ToolInstallStop) throw new Error(`${error.message} Nothing was written.`);
      throw error;
    }
    const release = bundleVersion(bundle);
    out.push(`cargo-verus: ${join(bundle, "cargo-verus")}${release ? ` (Verus ${release.version})` : ", with no version.json beside it"}`);
    const written: string[] = [];

    // What the installed tool writes for a new library crate, from a scratch directory, so its vstd dependency is the one it pairs with.
    const scratch = await mkdtemp(join(env.TMPDIR || tmpdir(), "pdd-kit-verus-new-"));
    let newManifest: string;
    try {
      const made = await runProcess(["cargo", "verus", "new", "--lib", fresh ? name : "probe"], { cwd: scratch, env, timeoutMs: quickTimeoutMs, signal });
      if (made.exit_code !== 0) throw new Error([...out, `\`cargo verus new --lib\` failed (exit ${made.exit_code ?? "none"}), so nothing was written:`, printedTail(tail(`${made.stdout}${made.stderr}`, 1_500))].join("\n"));
      newManifest = (await readFile(join(scratch, fresh ? name : "probe", "Cargo.toml"), "utf8")).trimStart();
      if (fresh) {
        if (!await create(files, manifest, `${newManifest.trimEnd()}\n`, written)) {
          throw new Error(`${printedPath(manifest)} appeared while scaffold ran, so it was left as it is: run this again to set up that crate.`);
        }
        await create(files, join(crate, ".gitignore"), `${(await readFile(join(scratch, name, ".gitignore"), "utf8").catch(() => "/target")).trimEnd()}\n`, written);
        await create(files, join(crate, "src", "lib.rs"), `use vstd::prelude::*;\n\n${emptyVerus}`, written);
      }
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
    const vstdLine = /^\s*vstd\s*=.*$/m.exec(newManifest)?.[0]?.trim();
    if (vstdLine === undefined) throw new Error([...out, "`cargo verus new` wrote no vstd dependency, so nothing was changed in the crate."].join("\n"));

    let edited: ReturnType<typeof manifestInPlace> = { text: "", added: [], notes: [] };
    await files.edit(manifest, text => {
      edited = manifestInPlace(text, vstdLine);
      return edited.added.length ? edited.text : undefined;
    });
    if (edited.added.length) out.push(`${manifest}: added ${edited.added.join("; ")}.`);
    out.push(...edited.notes.map(note => `note: ${note}.`));

    // The crate root: the library's when there is one, since the package's binaries see its specs through their import.
    const library = join(crate, "src", "lib.rs");
    const binary = join(crate, "src", "main.rs");
    const root = await files.kind(library) !== "missing" ? library : await files.kind(binary) !== "missing" ? binary : undefined;
    if (root === undefined) throw new Error([...out, `${crate} has neither src/lib.rs nor src/main.rs, so no spec module was added.`].join("\n"));
    const declared = await files.edit(root, rootWithSpecModule);
    if (declared !== undefined) out.push(`${root}: declared #[cfg(verus_only)] mod ${specModuleName};`);
    if (await files.kind(join(dirname(root), specModuleName, "mod.rs")) === "missing") await create(files, join(dirname(root), `${specModuleName}.rs`), [
      "//! The crate's one spec module, compiled only by the verifier: the specs of outside types and functions, and the spec",
      "//! functions and lemmas several files share. Nothing here runs, and it defines no macro. Each spec here is an",
      "//! assumption: give it a `// TRUSTED: <why>` comment directly above it. A plan reuses a spec declared here and never",
      "//! declares one again.",
      "use vstd::prelude::*;",
      "",
      emptyVerus,
    ].join("\n"), written);
    if (written.length) out.push(`Wrote ${written.join(", ")}.`);
    else if (!edited.added.length && declared === undefined) out.push("Everything scaffold writes was there already.");
  } finally {
    files.close();
  }

  const run = await runProcess(check, { cwd: crate, env, signal });
  const results = `${run.stdout}${run.stderr}`.split("\n").filter(line => /verification results::|^error|Finished/.test(line.trim()));
  out.push(`$ ${check.join(" ")}   (in ${crate}${env.CARGO_TARGET_DIR ? `, CARGO_TARGET_DIR=${env.CARGO_TARGET_DIR}` : ""})`, `exit ${run.exit_code ?? "none"}${run.timed_out ? ", timed out" : ""}`, ...results.map(line => printedTail(line.trim())));
  if (run.exit_code !== 0) out.push("--- last output", printedTail(tail(`${run.stdout}${run.stderr}`, 1_500)), `Verus didn't verify the crate. Run pdd-kit tool verus trust --crate ${shellQuote(crate)} for the verdict.`);
  return out.join("\n");
}
