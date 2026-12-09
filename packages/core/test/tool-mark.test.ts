import "./support/setup.ts";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { pinnedToolHome, ToolInstallStop, type PinnedTool } from "../src/backends/install.ts";

import { lscTool } from "../src/backends/lemmascript/lsc.ts";
import { lemmascriptSources } from "../src/backends/lemmascript/sources.ts";
import { palTool } from "../src/backends/pulse-c/index.ts";
import { pulseCSources } from "../src/backends/pulse-c/sources.ts";
import { palcsTool } from "../src/backends/pulse-csharp/index.ts";
import { pulseCsharpSources } from "../src/backends/pulse-csharp/sources.ts";
import { sourceCheckout } from "../src/backends/source.ts";
import { apalacheTool, tlaToolsTool } from "../src/backends/tla/pins.ts";
import { tlaSources } from "../src/backends/tla/sources.ts";
import { isIdChar, isMarkFor, isMarkId, isNameChar, isPlainName, markLine } from "../src/backends/tool-mark.ts";
import { verusTool } from "../src/backends/verus/bundle.ts";
import { verusToolSource } from "../src/backends/verus/sources.ts";

/** Every tool pdd-kit installs and marks: the pinned tools and the source checkouts of each backend's sources. */
async function markedTools(): Promise<{ tool: string; version: string }[]> {
  const sources = [
    ...await lemmascriptSources(),
    ...await pulseCSources(),
    ...await pulseCsharpSources(),
    ...await tlaSources(),
    verusToolSource,
  ];
  return [lscTool, palTool, palcsTool, tlaToolsTool(), apalacheTool(), verusTool, ...sources.map(sourceCheckout)];
}

test("every tool pdd-kit marks has a name and version of printable ASCII without a quote or backslash", async () => {
  const tools = await markedTools();
  assert.ok(tools.length >= 10, `${tools.length} tools`);
  for (const { tool, version } of tools) {
    assert.equal(isPlainName(tool), true, tool);
    assert.equal(isPlainName(version), true, `${tool} ${version}`);
  }
});

test("for every tool pdd-kit marks, the mark line is the JSON record of the tool, its version and the id, and a newline", async () => {
  for (const { tool, version } of await markedTools()) {
    const id = randomUUID();
    assert.equal(markLine(tool, version, id), `${JSON.stringify({ tool, version, id })}\n`);
    assert.equal(isMarkFor(markLine(tool, version, id), tool, version), true, `${tool} ${version}`);
  }
});

test("randomUUID gives an install id: lowercase hex and dashes", () => {
  for (let n = 0; n < 1000; n++) assert.equal(isMarkId(randomUUID()), true);
});

test("latin1 reads each byte as the one character of the same code", () => {
  const bytes = Buffer.from(Array.from({ length: 256 }, (_, b) => b));
  const text = bytes.toString("latin1");
  assert.equal(text.length, 256);
  for (let b = 0; b < 256; b++) assert.equal(text.charCodeAt(b), b);
  assert.ok(Buffer.from(text, "latin1").equals(bytes));
});

test("text outside printable ASCII is never a mark, in node as in the proof", () => {
  const line = markLine("tla", "1.8", "4e5f");
  assert.equal(isMarkFor(line, "tla", "1.8"), true);
  for (const name of ["tla\u{1F600}", "t\u00e9la", "tla\u007f", "tla\t", "\ud800", "tla\""]) {
    assert.equal(isPlainName(name), false, JSON.stringify(name));
    assert.equal(isMarkFor(markLine(name, "1.8", "4e5f"), name, "1.8"), false, JSON.stringify(name));
    assert.equal(isMarkFor(`${JSON.stringify({ tool: name, version: "1.8", id: "4e5f" })}\n`, name, "1.8"), false, JSON.stringify(name));
  }
  for (const text of [`${line.slice(0, -2)}\u{1F600}"}\n`, `\u{1F600}${line}`, `${line}\u{1F600}`, line.replace("4e5f", "4e\u{1F600}5f"), Buffer.from(line).toString("utf16le")]) {
    assert.equal(isMarkFor(text, "tla", "1.8"), false, JSON.stringify(text));
  }
  for (const c of ["\u{1F600}", "\ud83d", "", "ab", "G", "A", "/", ":", "`", "g"]) assert.equal(isIdChar(c), false, JSON.stringify(c));
  for (const c of [" ", "~", "a", "-", ".", "/"]) assert.equal(isNameChar(c), true, JSON.stringify(c));
  for (const c of ["\u001f", "\u007f", "\"", "\\", "\u00e9"]) assert.equal(isNameChar(c), false, JSON.stringify(c));
});

/** The check install.ts and uninstall made before tool-mark.ts: the regex finds the id, then the bytes must be the JSON line. */
function oldIsMark(bytes: Buffer, tool: string, version: string): boolean {
  const id = /^\{"tool":"[^"]*","version":"[^"]*","id":"([0-9a-f-]+)"\}\n$/.exec(bytes.toString("latin1"))?.[1];
  return id !== undefined && bytes.equals(Buffer.from(`${JSON.stringify({ tool, version, id })}\n`));
}

test("for a plain tool and version, isMarkFor on the latin1 text decides every mark as the old regex check did", () => {
  const tool = "tla";
  const version = "1.8";
  const line = markLine(tool, version, "4e5f-6a");
  const texts = new Set<string>([line, "", "\n", line.slice(0, -1), `${line}\n`, ` ${line}`, `${line.slice(0, -1)}\r\n`, line.toUpperCase()]);
  for (let at = 0; at < line.length; at++) {
    texts.add(line.slice(0, at) + line.slice(at + 1));
    for (const c of ["-", "a", "f", "g", "A", "0", "9", "\"", "\\", " ", "\u00e9", "\u{1F600}", "\u0000", "\n"]) {
      texts.add(line.slice(0, at) + c + line.slice(at + 1));
      texts.add(line.slice(0, at) + c + line.slice(at));
    }
  }
  for (const id of ["", "-", "---", "0", "abcdef0123456789", "ABC", "g", "4e5f 6a", "4e5f\u00e9"]) texts.add(`{"tool":"tla","version":"1.8","id":"${id}"}\n`);
  let accepted = 0;
  for (const text of texts) {
    for (const bytes of [Buffer.from(text, "utf8"), Buffer.from(text, "latin1")]) {
      const decision = isMarkFor(bytes.toString("latin1"), tool, version);
      assert.equal(decision, oldIsMark(bytes, tool, version), JSON.stringify(text));
      if (decision) accepted++;
    }
  }
  assert.ok(accepted > 10 && texts.size > 500, `${accepted} accepted of ${texts.size}`);
});

/** An online session with a fresh tools folder, both restored after the test. */
async function online(t: TestContext): Promise<string> {
  const tools = await mkdtemp(join(tmpdir(), "pdd-kit-mark-"));
  const saved = { PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE };
  process.env.PDD_KIT_TOOLS_HOME = tools;
  delete process.env.ATOMIC_OFFLINE;
  t.after(async () => {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(tools, { recursive: true, force: true });
  });
  return tools;
}

/** A tool `widget` at `version` whose install writes `tool` holding the version, and that counts as installed once it has. */
const widget = (version: string): PinnedTool => ({
  tool: "widget",
  version,
  installed: async dir => (await readFile(join(dir, "tool"), "utf8").catch(() => "")) === version,
  install: () => [{ argv: ["node", "-e", "require('node:fs').writeFileSync('tool', process.argv[1])", version] }],
  hosts: ["widgets.example.org"],
  relocatable: false,
});

test("an install marks its folder with the JSON line for a plain version, and repairs a folder under that mark", async t => {
  const tools = await online(t);
  for (const version of ["1.2.3"]) {
    const dir = join(tools, "widget", version);
    assert.equal(await pinnedToolHome(widget(version), AbortSignal.timeout(60_000)), dir);
    const first = await readFile(join(dir, ".pdd-kit-tool.json"), "utf8");
    const { id } = JSON.parse(first) as { id: string };
    assert.equal(first, `${JSON.stringify({ tool: "widget", version, id })}\n`);
    assert.equal(isMarkId(id), true);
    await rm(join(dir, "tool"));
    assert.equal(await pinnedToolHome(widget(version), AbortSignal.timeout(60_000)), dir);
    const again = await readFile(join(dir, ".pdd-kit-tool.json"), "utf8");
    assert.notEqual(again, first, `${version}: the repaired folder is marked anew`);
    assert.equal(again, `${JSON.stringify({ tool: "widget", version, id: (JSON.parse(again) as { id: string }).id })}\n`);
  }
});

test("a tool whose version is outside the proved names gets no install and no mark, even with a folder of its own JSON line there", async t => {
  const tools = await online(t);
  for (const version of ["1.2.3-\u00e9\u{1F600}", "1.2.3\t4", "1.2.3\"4", "1.2.3\\4"]) {
    const dir = join(tools, "widget", version);
    await assert.rejects(pinnedToolHome(widget(version), AbortSignal.timeout(60_000)), (error: Error) => error instanceof ToolInstallStop && /marks the folders it installs only for a tool name and version of printable ASCII without " or \\, so it can tell them as its own later: nothing was installed/.test(error.message), JSON.stringify(version));
    assert.equal(existsSync(dir), false, `${JSON.stringify(version)}: no folder`);
    // Windows can't name a folder with a tab, a quote or a backslash, so there only the non-ASCII one gets one.
    if (process.platform === "win32" && /[\t"\\]/.test(version)) continue;
    await mkdir(dir, { recursive: true });
    const line = `${JSON.stringify({ tool: "widget", version, id: "4e5f" })}\n`;
    await writeFile(join(dir, ".pdd-kit-tool.json"), line);
    await assert.rejects(pinnedToolHome(widget(version), AbortSignal.timeout(60_000)), ToolInstallStop);
    assert.equal(await readFile(join(dir, ".pdd-kit-tool.json"), "utf8"), line, `${JSON.stringify(version)}: the folder and its mark stay as they were`);
    assert.equal(existsSync(join(dir, "tool")), false);
  }
});

// The proof reads a string as Unicode characters and node as UTF-16 code units, which differ on an astral character
// (one character, two units) and on a lone surrogate (no character at all). The installs read a mark's bytes as latin1,
// one code unit below 256 per byte, so neither ever reaches the rule from a file, and the rule refuses both as text.
test("a mark holding an astral character or a lone surrogate, as UTF-8, WTF-8 or UTF-16 bytes, is never PDD Kit's: read as latin1, each byte is one code unit below 256, and the rule refuses it in node as the proof does", async t => {
  const tools = await online(t);
  const line = markLine("widget", "1.2.3", "4e5f");
  assert.equal(isMarkFor(Buffer.from(line).toString("latin1"), "widget", "1.2.3"), true);
  const id = line.indexOf("4e5f");
  const marks: Buffer[] = [];
  for (const c of ["\u{1F600}", "\ud83d", "\ude00", "\ud800", "\udfff"]) {
    const texts = [line.slice(0, id) + c + line.slice(id), line.slice(0, id + 2) + c + line.slice(id + 2), `${c}${line}`, `${line.slice(0, -1)}${c}\n`, line.replace("widget", `widget${c}`)];
    for (const text of texts) {
      assert.equal(isMarkFor(text, "widget", "1.2.3"), false, JSON.stringify(text));
      marks.push(Buffer.from(text, "utf8"), Buffer.from(text, "utf16le"));
    }
    assert.equal(isMarkFor(markLine("widget", "1.2.3", `4e${c}5f`), "widget", "1.2.3"), false, JSON.stringify(c));
    assert.equal(isMarkFor(markLine(`widget${c}`, "1.2.3", "4e5f"), `widget${c}`, "1.2.3"), false, JSON.stringify(c));
  }
  // WTF-8: a lone surrogate's own three bytes, which Buffer.from never writes and a file may still hold.
  for (const surrogate of [[0xed, 0xa0, 0x80], [0xed, 0xbf, 0xbf]]) marks.push(Buffer.concat([Buffer.from(line.slice(0, id)), Buffer.from(surrogate), Buffer.from(line.slice(id))]));
  for (const mark of marks) {
    const text = mark.toString("latin1");
    assert.equal(text.length, mark.length);
    assert.ok([...text].every(c => c.length === 1 && c.charCodeAt(0) < 256), mark.toString("hex"));
    assert.equal(isMarkFor(text, "widget", "1.2.3"), false, mark.toString("hex"));
  }
  // The install's own reading: a folder holding any of them is not PDD Kit's, so an install into it leaves the mark be.
  const dir = join(tools, "widget", "1.2.3");
  for (const mark of marks) {
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, ".pdd-kit-tool.json"), mark);
    assert.equal(await pinnedToolHome(widget("1.2.3"), AbortSignal.timeout(60_000)), dir);
    assert.ok((await readFile(join(dir, ".pdd-kit-tool.json"))).equals(mark), mark.toString("hex"));
  }
});

test("a folder that was there before, with a mark laid out otherwise, stays unmarked after an install into it", async t => {
  const tools = await online(t);
  for (const version of ["1.2.3"]) {
    const dir = join(tools, "widget", version);
    await mkdir(dir, { recursive: true });
    const foreign = `{"tool": "widget","version":${JSON.stringify(version)},"id":"4e5f"}\n`;
    await writeFile(join(dir, ".pdd-kit-tool.json"), foreign);
    assert.equal(await pinnedToolHome(widget(version), AbortSignal.timeout(60_000)), dir);
    assert.equal(await readFile(join(dir, ".pdd-kit-tool.json"), "utf8"), foreign, version);
  }
});
