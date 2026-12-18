import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { describe, test } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

import { runAstGrep } from "../src/index.ts";
import { needsNativeAddon } from "../../../tests/support/native-addon.ts";
import { temporary } from "./support/hermetic.ts";

const pddKit = resolve(import.meta.dirname, "..", "bin", "pdd-kit.mjs");

/** Three files of one-line matches, 130 in all: more than two pages of 50, in files whose paths sort a, b/c, d. */
const files = [["a.py", 60], [join("b", "c.py"), 40], ["d.py", 30]] as const;

/** Every match a search of `1` finds, in the order the native search sorts them: by path, then offset. */
const everyMatch = files.flatMap(([file, lines]) => Array.from({ length: lines }, (_, index) => `${file.replaceAll("\\", "/")}:${index + 1}`));

/** The matches a page's text shows, as path:line, and the skip its limit line names, if it has one. */
function read(text: string): { matches: string[]; next?: number } {
  const matches: string[] = [];
  let file = "";
  for (const line of text.split("\n")) {
    const heading = /^\[(.+)\]$/.exec(line);
    if (heading) file = heading[1]!.replaceAll("\\", "/");
    const match = /^\*(\d+)\|/.exec(line);
    if (match) matches.push(`${file}:${match[1]}`);
  }
  const next = /Page with skip: (\d+), or narrow paths\.$/.exec(text);
  return { matches, ...next ? { next: Number(next[1]) } : {} };
}

/** Pages a search from skip 0 with each skip the limit line names, until a page has none; asks each skip twice. */
async function pageThrough(search: (skip: number) => Promise<string>): Promise<{ shown: string[]; skips: number[] }> {
  const shown: string[] = [];
  const skips: number[] = [];
  for (let skip: number | undefined = 0; skip !== undefined;) {
    const text = await search(skip);
    assert.equal(await search(skip), text, `asking skip ${skip} again shows the same page`);
    const page = read(text);
    skips.push(skip);
    shown.push(...page.matches);
    assert.ok(skips.length <= everyMatch.length, "paging comes to a page without a limit line");
    skip = page.next;
  }
  return { shown, skips };
}

describe("paging ast_grep end to end", () => {
  test("a file that spans pages stays together when path order differs from alphabetical order", { skip: needsNativeAddon }, async t => {
    const root = temporary("pdd-kit-ast-order-");
    t.after(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, "Z.py"), "1\n");
    await writeFile(join(root, "a.py"), "1\n".repeat(50));

    const { shown } = await pageThrough(async skip => {
      const page = await runAstGrep({ pat: "1", paths: ["."], skip }, { cwd: root });
      if (skip === 0) assert.deepEqual(page.details.files, ["Z.py", "a.py"]);
      return page.content[0]?.text ?? "";
    });
    assert.deepEqual(shown, ["Z.py:1", ...Array.from({ length: 50 }, (_, i) => `a.py:${i + 1}`)]);
  });

  test("while the files don't change, following each skip the limit line names shows every match exactly once, in order, through the tool the extensions call and through pdd-kit mcp", { skip: needsNativeAddon }, async () => {
    const root = temporary("pdd-kit-ast-paging-");
    try {
      await mkdir(join(root, "b"));
      for (const [file, lines] of files) await writeFile(join(root, file), "1\n".repeat(lines), "utf8");
      const query = { pat: "1", paths: ["."] };

      // runAstGrep, which the Atomic and Pi extensions call as their ast_grep tool.
      const direct = await pageThrough(async skip => (await runAstGrep({ ...query, skip }, { cwd: root })).content[0]?.text ?? "");
      assert.deepEqual(direct.skips, [0, 50, 100], "each skip the limit line named starts where the last page ended");
      assert.deepEqual(direct.shown, everyMatch, "every match exactly once, in path and offset order");

      // The ast_grep tool of `pdd-kit mcp`, over stdin and stdout, as an agent's MCP client calls it.
      const client = new Client({ name: "pdd-kit-test", version: "1.0.0" });
      await client.connect(new StdioClientTransport({ command: process.execPath, args: [pddKit, "mcp"], cwd: root, stderr: "pipe" }));
      try {
        const served = await pageThrough(async skip => {
          const result = await client.callTool({ name: "ast_grep", arguments: { ...query, skip } });
          assert.equal(result.isError, undefined, `skip ${skip}`);
          return (result.content as Array<{ text: string }>)[0]?.text ?? "";
        });
        assert.deepEqual(served, direct, "the MCP tool pages the same way");
      } finally {
        await client.close();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
