import assert from "node:assert/strict";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { describe, test } from "node:test";

import { runAstGrep } from "../src/index.ts";
import { commonSearchPath } from "../src/tools/ast-grep.ts";
import { needsNativeAddon } from "../../../tests/support/native-addon.ts";
import { temporary } from "./support/hermetic.ts";
import { doubles } from "./support/skip-samples.ts";


const packageRoot = resolve(import.meta.dirname, "..");

describe("ast_grep parity contract", () => {
  test("validates pattern, skip, path entries, invalid globs, and external URLs", { skip: needsNativeAddon }, async () => {
    const path = "test/fixtures/ast-grep/src/lib.rs";
    await assert.rejects(runAstGrep({ pat: "  \n", paths: [path] }, { cwd: packageRoot }), /pat must not be empty/);
    await assert.rejects(runAstGrep({ pat: "fn", paths: [path], skip: -1 }, { cwd: packageRoot }), /skip must be a number from 0 to 4294967295/);
    await assert.rejects(runAstGrep({ pat: "fn", paths: [path], skip: Number.POSITIVE_INFINITY }, { cwd: packageRoot }), /skip must be a number from 0 to 4294967295/);
    // The native offset is a u32: 2^32 would wrap round to 0 and show page 1 as if it were later.
    await assert.rejects(runAstGrep({ pat: "fn", paths: [path], skip: 4294967296 }, { cwd: packageRoot }), /skip must be a number from 0 to 4294967295/);
    await assert.rejects(runAstGrep({ pat: "fn", paths: [path], skip: 4294967295.5 }, { cwd: packageRoot }), /skip must be a number from 0 to 4294967295/);
    await assert.rejects(runAstGrep({ pat: "fn", paths: [path], skip: Number.NaN }, { cwd: packageRoot }), /skip must be a number from 0 to 4294967295/);
    // Refused at the boundary: -Infinity, which has no integer reading, and finite skips past the u32 range (2 ** 53 + 1
    // is 2 ** 53 as a double). validateSkip refuses a skip that isn't a finite number up to the maximum, then asks the
    // skip rule of the floored skip.
    for (const skip of [Number.NEGATIVE_INFINITY, 1e300, 2 ** 53 + 1, Number.MAX_SAFE_INTEGER]) {
      await assert.rejects(runAstGrep({ pat: "fn", paths: [path], skip }, { cwd: packageRoot }), /skip must be a number from 0 to 4294967295/, String(skip));
    }
    // An untyped caller can pass a skip that isn't a number at all: it's refused as it is, never read as a number.
    for (const skip of [null, "", "5", false, true, [], 1n, Symbol("skip")]) {
      await assert.rejects(runAstGrep({ pat: "fn", paths: [path], skip: skip as unknown as number }, { cwd: packageRoot }), { name: "ToolError", message: /skip must be a number from 0 to 4294967295/ }, String(skip));
    }
    const largest = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: [path], skip: 4294967295 }, { cwd: packageRoot });
    assert.equal(largest.content[0]?.text, "2 matches in 1 file; nothing at skip 4294967295");
    await assert.rejects(runAstGrep({ pat: "fn", paths: ["  "] }, { cwd: packageRoot }), /paths must not contain empty entries/);
    await assert.rejects(runAstGrep({ pat: "fn", paths: ["https://example.com/a.rs"] }, { cwd: packageRoot }), /searches local files, not URLs: https:\/\/example\.com\/a\.rs/);
    await assert.rejects(runAstGrep({ pat: "fn", paths: ["test/fixtures/ast-grep/src/[" ] }, { cwd: packageRoot }), /invalid glob/);

    const floored = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: [path], skip: 0.9 }, { cwd: packageRoot });
    assert.equal(floored.details.matchCount, 2);
    const half = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: [path], skip: 0.5 }, { cwd: packageRoot });
    assert.equal(half.details.matchCount, 2, "a fraction is floored to the whole number below it, so paging sees whole numbers only");
  });

  test("takes and floors exactly the skips it took before it checked the floored skip is a safe integer, on 3,000 sampled doubles", { skip: needsNativeAddon }, async () => {
    // The rule before: refuse what isn't finite or what the skip rule refuses on the raw double, and floor the rest
    // (+ 0 reads -0 as the skip 0 it is, as the result shows it).
    const before = (value: number) => !Number.isFinite(value) || !(value >= 0 && value <= 4294967295) ? "refused" : Math.floor(value) + 0;
    const path = "test/fixtures/ast-grep/src/lib.rs";
    for (const value of doubles(3000)) {
      let now: number | "refused";
      try {
        // Two matches: a skip of 0 or 1 shows 2 or 1 of them, and a skip of 2 or more names itself.
        const result = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: [path], skip: value }, { cwd: packageRoot });
        now = result.details.matchCount > 0 ? 2 - result.details.matchCount : Number(/nothing at skip (\d+)$/.exec(result.content[0]?.text ?? "")?.[1]);
      } catch (error) {
        assert.match(String(error), /skip must be a number from 0 to 4294967295/, String(value));
        now = "refused";
      }
      assert.equal(now, before(value), String(value));
    }
  });

  test("falls back to the separator for disjoint roots", () => {
    assert.equal(commonSearchPath(["C:\\one", "D:\\two"]), sep);
  });

  test("drops missing paths when another explicit target survives and fails when all are missing", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;
    const existing = "test/fixtures/ast-grep/src/lib.rs";
    const partial = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: ["does-not-exist.rs", existing] }, { cwd });
    assert.equal(partial.details.filesSearched, 1);
    assert.match(partial.content[0]?.text ?? "", /lib\.rs/);
    await assert.rejects(
      runAstGrep({ pat: "fn", paths: ["missing-a.rs", "missing-b.rs"] }, { cwd }),
      /ast_grep path does not exist: missing-a\.rs/,
    );
  });

  test("searches files, directories, direct-child globs, recursive globs, and merged explicit paths", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;
    const fixture = "test/fixtures/ast-grep/src/lib.rs";
    const fileResult = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: [fixture] }, { cwd });
    assert.equal(fileResult.details.filesSearched, 1);

    const directoryResult = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: ["test/fixtures/ast-grep/src"] }, { cwd });
    assert.equal(directoryResult.details.filesSearched, 2);

    const direct = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: ["test/fixtures/ast-grep/src/*.rs"] }, { cwd });
    const recursive = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: ["test/fixtures/ast-grep/**/*.rs"] }, { cwd });
    assert.equal(direct.details.filesSearched, 2);
    assert.equal(recursive.details.filesSearched >= direct.details.filesSearched, true);

    const merged = await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: ["test/fixtures/ast-grep/src/lib.rs", "test/fixtures/ast-grep/verus/lib.rs"], skip: 1 }, { cwd });
    const mergedText = merged.content[0]?.text ?? "";
    assert.equal(merged.details.matchCount >= 1, true);
    assert.equal(mergedText.indexOf("src/lib.rs") < mergedText.indexOf("verus/lib.rs"), true);
  });

  test("names files relative to a working folder reached through a symbolic link", { skip: needsNativeAddon }, async () => {
    const root = temporary("pdd-kit-linked-cwd-");
    try {
      await mkdir(join(root, "real"));
      await writeFile(join(root, "real", "lib.rs"), "pub fn add(a: u32, b: u32) -> u32 { a + b }\n", "utf8");
      await symlink(join(root, "real"), join(root, "linked"), "junction");
      const result = await runAstGrep({ pat: "pub fn $NAME($$$) -> $RET { $$$ }", paths: ["lib.rs"] }, { cwd: join(root, "linked") });
      assert.match(result.content[0].text, /^1 match in 1 file\n\[lib\.rs\]$/m);
      assert.deepEqual(result.details.files, ["lib.rs"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("searches files with the documented .dockerfile extension", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;
    const root = temporary("pdd-kit-dockerfile-extension-");
    const path = join(root, "app.dockerfile");
    await writeFile(path, "FROM ubuntu\n", "utf8");
    try {
      const result = await runAstGrep({ pat: "FROM $IMAGE", paths: [path] }, { cwd });
      assert.equal(result.details.filesSearched, 1);
      assert.equal(result.details.matchCount, 1);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("renders complete multiline matches, sorted comma-separated captures, and details metadata", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;
    const result = await runAstGrep({ pat: "fn $NAME($$$) -> $RET { $$$ }", paths: ["test/fixtures/ast-grep/src/lib.rs"] }, { cwd });
    const text = result.content[0]?.text ?? "";
    assert.match(text, /^\[test\/fixtures\/ast-grep\/src\/lib\.rs\]$/m);
    assert.match(text, /^\*11\|fn helper_count/m);
    assert.match(text, /^     items\.len\(\)$/m);
    assert.match(text, /^ \}/m);
    assert.match(text, /^meta: NAME=helper_count, RET=usize$/m);
    assert.equal(result.details.cwd, cwd);
    assert.equal(result.details.scopePath, "test/fixtures/ast-grep/src/lib.rs");
    assert.equal(result.details.searchPath, join(cwd, "test/fixtures/ast-grep/src/lib.rs"));
    assert.deepEqual(result.details.files, ["test/fixtures/ast-grep/src/lib.rs"]);
    assert.deepEqual(result.details.fileMatches, [{ path: "test/fixtures/ast-grep/src/lib.rs", count: 1 }]);
    assert.equal(result.details.displayContent, text);
  });

  test("keeps ast-grep metavariable semantics for anonymous, named, variadic, and repeated captures", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;
    const root = temporary("pdd-kit-ast-meta-");
    const source = join(root, "meta.ts");
    await writeFile(source, "const same = value + value;\nconst other = value + other;\nfunction f(a,b) { return a; }\n", "utf8");
    try {
      const repeated = await runAstGrep({ pat: "const $NAME = $X + $X;", paths: [source] }, { cwd });
      const anonymous = await runAstGrep({ pat: "const $_ = $_ + $_;", paths: [source] }, { cwd });
      const variadic = await runAstGrep({ pat: "function $NAME($$$ARGS) { $$$BODY }", paths: [source] }, { cwd });
      assert.equal(repeated.details.matchCount, 1);
      assert.match(repeated.content[0]?.text ?? "", /meta: NAME=same, X=value/);
      assert.equal(anonymous.details.matchCount, 2);
      assert.equal(variadic.details.matchCount, 1);
      assert.match(variadic.content[0]?.text ?? "", /meta: ARGS=\[a, ,, b\], BODY=\[return a;\], NAME=f/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("uses exact no-match and result-limit messages", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;
    const noMatch = await runAstGrep({ pat: "fn definitely_absent($$$) { $$$ }", paths: ["test/fixtures/ast-grep/src/lib.rs"] }, { cwd });
    assert.equal(noMatch.content[0]?.text, "No matches found");

    const root = temporary("pdd-kit-ast-limit-");
    const many = join(root, "many.py");
    await writeFile(many, "1\n".repeat(55), "utf8");
    try {
      const limited = await runAstGrep({ pat: "1", paths: [many] }, { cwd });
      assert.equal(limited.details.matchCount, 50);
      assert.equal(limited.details.limitReached, true);
      assert.equal(limited.details.totalMatches, 55);
      const limitedText = limited.content[0]?.text ?? "";
      assert.equal(limitedText.split("\n")[0], "55 matches in 1 file", "the total comes first, so how many needs no paging");
      assert.equal(limitedText.endsWith("Result limit reached: matches 1-50 of 55 shown. Page with skip: 50, or narrow paths."), true, limitedText.slice(-200));
      assert.deepEqual(limited.details.meta, { limits: { resultLimit: { reached: 50 } } });
      const middle = await runAstGrep({ pat: "1", paths: [many], skip: 3 }, { cwd });
      const middleText = middle.content[0]?.text ?? "";
      assert.equal(middleText.endsWith("Result limit reached: matches 4-53 of 55 shown. Page with skip: 53, or narrow paths."), true, middleText.slice(-200));
      const last = await runAstGrep({ pat: "1", paths: [many], skip: 50 }, { cwd });
      assert.equal(last.details.matchCount, 5);
      assert.equal(last.details.limitReached, false);
      assert.equal(last.content[0]?.text.split("\n")[0], "55 matches in 1 file");
      assert.doesNotMatch(last.content[0]?.text ?? "", /Result limit reached/);
      const past = await runAstGrep({ pat: "1", paths: [many], skip: 55 }, { cwd });
      assert.equal(past.details.matchCount, 0);
      assert.equal(past.content[0]?.text, "55 matches in 1 file; nothing at skip 55", "paging past the end still states the total");
      await writeFile(join(root, "broken.py"), "1\ndef broken(:\n", "utf8");
      const brokenPast = await runAstGrep({ pat: "1", paths: [root], skip: 100 }, { cwd });
      const brokenText = brokenPast.content[0]?.text ?? "";
      assert.equal(brokenText.split("\n")[0], "56 matches in 2 files; nothing at skip 100", brokenText);
      assert.doesNotMatch(brokenText, /No matches found/, "a file with parse issues and matches is not reported as no matches");
      assert.match(brokenText, /broken\.py: parse error \(first at line 2\)/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("reports parse issues after an exact no-match diagnostic and caps unique errors at 20", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;
    const root = temporary("pdd-kit-ast-parse-");
    const paths: string[] = [];
    try {
      for (let index = 0; index < 25; index++) {
        const path = join(root, `broken-${index}.py`);
        await writeFile(path, "def broken(:\n    return 1\n", "utf8");
        paths.push(path);
      }
      const result = await runAstGrep({ pat: "def definitely_absent($$$): $$$", paths }, { cwd });
      const text = result.content[0]?.text ?? "";
      assert.match(text, /^No matches found\. Parse issues mean the query may be mis-scoped; narrow paths before concluding absence\./);
      assert.match(text, /Parse errors \(non-fatal\):/);
      assert.equal(result.details.parseErrors.length, 20);
      assert.equal(result.details.parseErrorsTotal, 25);
      assert.match(text, /5 more parse errors omitted/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("preserves successful mixed-language matches and exercises representative added grammars", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;
    const mixed = await runAstGrep({ pat: "function $NAME($$$) { $$$ }", paths: ["test/fixtures/ast-grep/mixed"] }, { cwd });
    assert.match(mixed.content[0]?.text ?? "", /component\.ts/);
    assert.match(mixed.content[0]?.text ?? "", /pattern failed to parse for verus/);

    const cases: Array<{ path: string; pattern: string }> = [
      { path: "test/fixtures/ast-grep/languages/sample.go", pattern: "func $NAME() { $$$ }" },
      { path: "test/fixtures/ast-grep/languages/sample.yaml", pattern: "$KEY: $VALUE" },
      { path: "test/fixtures/ast-grep/languages/sample.json", pattern: '{"name": $VALUE}' },
      { path: "test/fixtures/ast-grep/languages/sample.pl", pattern: "sub greet { $$$ }" },
      { path: "test/fixtures/ast-grep/languages/sample.clj", pattern: "(defn $NAME $$$)" },
      { path: "test/fixtures/ast-grep/languages/sample.tsx", pattern: "function $NAME($$$) { $$$ }" },
      { path: "test/fixtures/ast-grep/languages/sample.html", pattern: "<$TAG class='foo'>$$$</$TAG>" },
      { path: "test/fixtures/ast-grep/languages/sample.fst", pattern: "let $NAME $$$ = $BODY" },
      { path: "test/fixtures/ast-grep/languages/sample.dfy", pattern: "lemma $NAME($$$) ensures $$$ { $$$ }" },
      { path: "test/fixtures/ast-grep/languages/sample.lean", pattern: "theorem $NAME ($$$) : $TYPE := $PROOF" },
    ];
    for (const [index, item] of cases.entries()) {
      const result = await runAstGrep({ pat: item.pattern, paths: [item.path] }, { cwd });
      assert.equal(result.details.matchCount > 0, true, `${item.path} should be structurally searchable`);
      assert.equal(result.details.parseErrorsTotal, 0, `${item.path} should parse without diagnostics`);
    }
  });

  test("passes an aborted tool signal through to native search", { skip: needsNativeAddon }, async () => {
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: ["test/fixtures/ast-grep/src/lib.rs"] }, { cwd: packageRoot, signal: controller.signal }),
      /Aborted: Signal/,
    );
  });

  test("leaves caller abort handlers intact and cancels every shared-signal search", { skip: needsNativeAddon }, async () => {
    const cwd = packageRoot;
    const file = "test/fixtures/ast-grep/src/lib.rs";
    const controller = new AbortController();
    let callerAbortCount = 0;
    const callerHandler = () => {
      callerAbortCount += 1;
    };
    controller.signal.onabort = callerHandler;
    await runAstGrep({ pat: "fn $NAME($$$) { $$$ }", paths: [file] }, { cwd, signal: controller.signal });
    assert.equal(controller.signal.onabort, callerHandler);
    controller.abort();
    assert.equal(callerAbortCount, 1);

    const root = temporary("pdd-kit-shared-abort-");
    const source = join(root, "many.py");
    await writeFile(source, "value = 1\n".repeat(200_000), "utf8");
    try {
      const shared = new AbortController();
      const first = runAstGrep({ pat: "1", paths: [source] }, { cwd, signal: shared.signal });
      const second = runAstGrep({ pat: "1", paths: [source] }, { cwd, signal: shared.signal });
      setTimeout(() => shared.abort(), 0);
      await Promise.all([assert.rejects(first, /Aborted: Signal/), assert.rejects(second, /Aborted: Signal/)]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("refuses a path with any URL scheme, since an agent's own resource URLs have no file here", async () => {
    await assert.rejects(runAstGrep({ pat: "fn", paths: ["artifact://fixture/lib.rs"] }, { cwd: packageRoot }), /searches local files, not URLs: artifact:\/\/fixture\/lib\.rs/);
    await assert.rejects(runAstGrep({ pat: "fn", paths: ["file:///etc/passwd"] }, { cwd: packageRoot }), /searches local files, not URLs/);
  });
});
