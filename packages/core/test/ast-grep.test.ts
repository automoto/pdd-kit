import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { describe, test } from "node:test";

import { astGrepTool, runAstGrep } from "../src/index.ts";
import { needsNativeAddon } from "../../../tests/support/native-addon.ts";


const packageRoot = resolve(import.meta.dirname, "..");

describe("ast_grep", () => {
  test("finds Rust entrypoints, captures metavariables, groups line-number output, and reports parse errors non-fatally", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;

    const result = await runAstGrep({
        pat: "fn $NAME($$$) { $$$ }",
        paths: ["test/fixtures/ast-grep/src"],
      }, { cwd });

    const text = result.content[0]?.text ?? "";
    assert.match(text, /^\[test\/fixtures\/ast-grep\/src\/lib\.rs\]$/m);
    assert.doesNotMatch(text, /\[test\/fixtures\/ast-grep\/src\/lib\.rs#[0-9A-F]{4}\]/);
    assert.match(text, /meta: NAME=login/);
    assert.match(text, /meta: NAME=helper_count/);
    assert.match(text, /Parse errors \(non-fatal\):/);
    assert.match(text, /broken\.rs: parse error/);
    assert.equal(result.details.matchCount >= 2, true);
    assert.equal(result.details.fileCount >= 1, true);
    assert.equal(result.details.filesSearched, 2);
    assert.equal(result.details.parseErrorsTotal, 1);
    assert.deepEqual(
      result.details.parseErrors.map((error: { path: string }) => error.path),
      ["test/fixtures/ast-grep/src/broken.rs"],
    );
  });

  test("names a file in a folder whose name starts with `..` relative to the working folder, and one outside it through `..` by its full path", { skip: needsNativeAddon }, async () => {
    const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-ast-grep-dots-"));
    try {
      const cwd = join(scratch, "project");
      await mkdir(join(cwd, "..cache"), { recursive: true });
      await writeFile(join(cwd, "..cache", "lib.rs"), "pub fn kept(a: u32) -> u32 { a }\n");
      await writeFile(join(scratch, "x.rs"), "pub fn outside(a: u32) -> u32 { a }\n");
      const named = async (path: string) => {
        const result = await runAstGrep({ pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: [path] }, { cwd });
        return [...(result.content[0]?.text ?? "").matchAll(/^\[(.+)\]$/gm)].map(match => match[1]!);
      };
      assert.deepEqual(await named("..cache"), ["..cache/lib.rs"]);
      const outside = await named("../x.rs");
      assert.equal(outside.length, 1, outside.join("\n"));
      assert.ok(isAbsolute(outside[0]!) && outside[0]!.endsWith("x.rs"), outside[0]);
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  test("finds Rust functions with return types", { skip: needsNativeAddon }, async () => {
    const privateResult = await runAstGrep({
        pat: "fn $NAME($$$) -> $RET { $$$ }",
        paths: ["test/fixtures/ast-grep/src/lib.rs"],
      }, { cwd: packageRoot });
    const publicResult = await runAstGrep({
        pat: "pub fn $NAME($$$) -> $RET { $$$ }",
        paths: ["test/fixtures/ast-grep/src/lib.rs"],
      }, { cwd: packageRoot });

    const privateText = privateResult.content[0]?.text ?? "";
    const publicText = publicResult.content[0]?.text ?? "";
    assert.match(privateText, /^\[test\/fixtures\/ast-grep\/src\/lib\.rs\]$/m);
    assert.match(publicText, /^\[test\/fixtures\/ast-grep\/src\/lib\.rs\]$/m);
    assert.match(privateText, /meta: NAME=helper_count, RET=usize/);
    assert.match(publicText, /meta: NAME=login, RET=bool/);
    assert.equal(privateResult.details.matchCount >= 1, true);
    assert.equal(publicResult.details.matchCount >= 1, true);
  });

  test("preserves matches when the directory walker reports a non-fatal entry error", { skip: needsNativeAddon }, async () => {
    if (process.platform === "win32" || process.getuid?.() === 0) return;
    const root = await mkdtemp(join(tmpdir(), "pdd-kit-natives-walk-error-"));
    const denied = join(root, "denied");
    await mkdir(denied);
    await writeFile(join(root, "ok.rs"), "fn ok_entry() { }\n", "utf8");
    await writeFile(join(denied, "hidden.rs"), "fn hidden_entry() { }\n", "utf8");
    await chmod(denied, 0o000);
    try {
      const result = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: [root] }, { cwd: packageRoot });

      const text = result.content[0]?.text ?? "";
      assert.match(text, /meta: NAME=ok_entry/);
      assert.match(text, /Parse errors \(non-fatal\):/);
      assert.equal(result.details.matchCount >= 1, true);
      assert.equal(result.details.parseErrorsTotal >= 1, true);
      assert.match(result.details.parseErrors[0]?.message ?? "", /walk error:/);
    } finally {
      await chmod(denied, 0o700).catch(() => undefined);
      await rm(root, { recursive: true, force: true });
    }
  });

  test("continues mixed-language searches when a pattern fails to compile for another language", { skip: needsNativeAddon }, async () => {
    const result = await runAstGrep({
        pat: "function $NAME($$$) { $$$ }",
        paths: ["test/fixtures/ast-grep/mixed"],
      }, { cwd: packageRoot });

    const text = result.content[0]?.text ?? "";
    assert.match(text, /^\[test\/fixtures\/ast-grep\/mixed\/component\.ts\]$/m);
    assert.doesNotMatch(text, /\[test\/fixtures\/ast-grep\/mixed\/component\.ts#[0-9A-F]{4}\]/);
    assert.match(text, /meta: NAME=helperValue/);
    assert.match(text, /Parse errors \(non-fatal\):/);
    assert.match(text, /mixed\/lib\.rs: pattern failed to parse for verus:/);
    assert.equal(result.details.matchCount >= 1, true);
    assert.equal(result.details.fileCount, 1);
    assert.equal(result.details.filesSearched, 2);
    assert.equal(result.details.parseErrorsTotal, 1);
    assert.deepEqual(
      result.details.parseErrors.map((error: { path: string }) => error.path),
      ["test/fixtures/ast-grep/mixed/lib.rs"],
    );
  });

  test("parses Verus-specific Rust files and still matches plain Rust functions", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;

    const specResult = await runAstGrep({
        pat: "pub spec fn $NAME($$$) -> $RET { $$$ }",
        paths: ["test/fixtures/ast-grep/verus/lib.rs"],
      }, { cwd });
    const ensuresResult = await runAstGrep({
        pat: "proof fn $NAME($$$) requires $$$ ensures $$$ { $$$ }",
        paths: ["test/fixtures/ast-grep/verus/lib.rs"],
      }, { cwd });
    const plainRustResult = await runAstGrep({
        pat: "fn $NAME($$$) { $$$ }",
        paths: ["test/fixtures/ast-grep/verus/lib.rs"],
      }, { cwd });

    assert.match(specResult.content[0]?.text ?? "", /meta: NAME=double_spec, RET=int/);
    assert.match(ensuresResult.content[0]?.text ?? "", /meta: NAME=double_nonnegative/);
    assert.match(plainRustResult.content[0]?.text ?? "", /meta: NAME=plain_rust_helper/);
    assert.equal(specResult.details.parseErrorsTotal, 0);
    assert.equal(ensuresResult.details.parseErrorsTotal, 0);
    assert.equal(plainRustResult.details.parseErrorsTotal, 0);
  });

  test("searches F* files and parses a .fst file with a #lang-pulse line as Pulse", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;

    const fstar = await runAstGrep({ pat: "val $NAME : $TYPE", paths: ["test/fixtures/ast-grep/languages/sample.fst"] }, { cwd });
    const pulse = await runAstGrep({ pat: "fn $NAME $$$ { $$$ }", paths: ["test/fixtures/ast-grep/pulse/Counter.fst"] }, { cwd });

    assert.match(fstar.content[0]?.text ?? "", /meta: NAME=greet, TYPE=string -> string/);
    assert.equal(fstar.details.matchCount, 1);
    assert.equal(fstar.details.parseErrorsTotal, 0);
    const pulseText = pulse.content[0]?.text ?? "";
    assert.match(pulseText, /^\*6\|fn incr \(r:ref int\)$/m);
    assert.match(pulseText, /^meta: NAME=incr$/m);
    assert.match(pulseText, /^meta: NAME=swap$/m);
    assert.equal(pulse.details.matchCount, 2);
    assert.equal(pulse.details.parseErrorsTotal, 0);
  });

  // The description is what tells an agent to reach for ast_grep over text search, so each pattern it shows for a
  // formal language must find something in real code of that language, and parse there without issues.
  test("every formal-language pattern the description shows matches its language's code without parse issues", { skip: needsNativeAddon }, async () => {
    assert.match(astGrepTool.description, /before grep/);
    const examples: Array<[pattern: string, path: string]> = [
      ["proof fn $NAME($$$) requires $$$ ensures $$$ { $$$ }", "test/fixtures/ast-grep/formal/cart.rs"],
      ["pub proof fn $NAME($$$) requires $$$ ensures $$$ { $$$ }", "test/fixtures/ast-grep/formal/cart.rs"],
      ["proof fn $NAME<$$$T>($$$) requires $$$ ensures $$$ { $$$ }", "test/fixtures/ast-grep/formal/cart.rs"],
      ["assert($E) by ($SOLVER)", "test/fixtures/ast-grep/formal/cart.rs"],
      ["theorem $NAME $$$", "test/fixtures/ast-grep/formal/Arith.lean"],
      ["@[simp] $DECL", "test/fixtures/ast-grep/formal/Arith.lean"],
      ["val $NAME : $TYPE", "test/fixtures/ast-grep/languages/sample.fst"],
      ["fn $NAME $$$ requires $PRE ensures $POST { $$$ }", "test/fixtures/ast-grep/pulse/Counter.fst"],
      ["$NAME($$$) == $DEF", "test/fixtures/ast-grep/formal/Counter.tla"],
      ["Spec == $INIT /\\ [][$NEXT]_$VARS", "test/fixtures/ast-grep/formal/Counter.tla"],
      ["lemma $NAME($$$) ensures $$$ { $$$ }", "test/fixtures/ast-grep/languages/sample.dfy"],
      ["$RET $NAME($$$) { $$$ }", "test/fixtures/ast-grep/formal/checked.c"],
      ["Pal.Invariant($COND)", "test/fixtures/ast-grep/formal/Sum.cs"],
      ["export function $NAME($$$): $RET { $$$ }", "test/fixtures/ast-grep/formal/clamp.ts"],
    ];
    const shown = astGrepTool.description.split("\n").filter((line: string) => line.startsWith("- "))
      .flatMap((line: string) => [...line.matchAll(/`([^`]*\$[^`]*)`/g)].map(match => match[1]));
    assert.deepEqual(shown, examples.map(([pattern]) => pattern), "the description shows exactly the patterns checked here");
    for (const [pattern, path] of examples) {
      const result = await runAstGrep({ pat: pattern, paths: [path] }, { cwd: packageRoot });
      assert.ok(result.details.matchCount > 0, `${pattern} finds nothing in ${path}`);
      assert.equal(result.details.parseErrorsTotal, 0, `${pattern} on ${path}: ${result.content[0]?.text}`);
    }
  });

  test("finds Python entrypoints in tracked project sources", { skip: needsNativeAddon }, async () => {
    assert.match(astGrepTool.description, /astro, bash, c, cmake/);
    assert.match(astGrepTool.description, /perl, php, powershell, protobuf/);
    // The project an agent searches has no PDD Kit docs, so the snippet names the page inside the installed core.
    const doc = /Its usage is in (.+\.md)\.$/.exec(astGrepTool.promptSnippet)?.[1];
    assert.equal(doc, join(packageRoot, "docs", "ast-grep.md"), astGrepTool.promptSnippet);
    assert.ok(isAbsolute(doc));
    assert.match(await readFile(doc, "utf8"), /ast_grep/);
    assert.equal(
      astGrepTool.promptGuidelines.some((guideline: string) => guideline.includes("Patterns compile independently per language")),
      true,
    );
    const result = await runAstGrep({
        pat: "def $NAME($$$ARGS) -> $RET: $$$BODY",
        paths: ["test/fixtures/ast-grep/python/project.py"],
      }, { cwd: packageRoot });

    const text = result.content[0]?.text ?? "";
    assert.match(text, /^\[test\/fixtures\/ast-grep\/python\/project\.py\]$/m);
    assert.match(text, /NAME=resolve_project_root/);
    assert.equal(result.details.matchCount, 1);
    assert.equal(result.details.filesSearched, 1);
    assert.equal(result.details.parseErrorsTotal, 0);
  });

  test("reports Python syntax recovered with missing nodes as a non-fatal parse error", { skip: needsNativeAddon }, async () => {
    const root = await mkdtemp(join(tmpdir(), "pdd-kit-python-parse-error-"));
    const sourcePath = join(root, "broken.py");
    await writeFile(sourcePath, "async def broken(:\n    pass\n", "utf8");

    try {
      const result = await runAstGrep({ pat: "async def $NAME($$$ARGS): $$$BODY", paths: [sourcePath] }, { cwd: packageRoot });

      assert.match(result.content[0]?.text ?? "", /NAME=broken/);
      assert.match(result.content[0]?.text ?? "", /Parse errors \(non-fatal\):/);
      assert.equal(result.details.matchCount, 1);
      assert.equal(result.details.parseErrorsTotal, 1);
      assert.match(result.details.parseErrors[0]?.message ?? "", /error or missing nodes/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("returns a normal no-match result", { skip: needsNativeAddon }, async () => {
    const result = await runAstGrep({ pat: "fn definitely_absent($$$) { $$$ }", paths: ["test/fixtures/ast-grep/src/lib.rs"] }, { cwd: packageRoot });

    assert.equal(result.details.matchCount, 0);
    assert.match(result.content[0]?.text ?? "", /No matches found/);
  });
});
