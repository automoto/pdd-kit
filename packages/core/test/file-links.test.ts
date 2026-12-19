import { setVariables, temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { registry } from "../src/backends/registry.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { fileSpans } from "../src/progress/chat-preview.ts";
import { linkKind, readableType } from "../src/progress/file-link-rules.ts";
import { fileLinker, linkedMarkdown, tuiOpensLinks, type FileLink } from "../src/progress/file-links.ts";
import { previewRows, progressPanel, type PanelKey } from "../src/progress/view.ts";
import { eventually } from "./support/eventually.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

const native = { skip: needsNativeAddon };
const local = {};

test("file previews and Markdown implement the proven link decision across platforms, modes, openers, locations and path classes", () => {
  const projects = [
    { platform: "linux", root: "/my app", file: "file:///my%20app", vscode: "vscode://file/my%20app" },
    { platform: "linux", root: "/my app", distro: "Ubuntu 24", file: "file://wsl.localhost/Ubuntu%2024/my%20app", vscode: "vscode://vscode-remote/wsl+Ubuntu%2024/my%20app" },
    { platform: "win32", root: "C:\\my app", file: "file:///C:/my%20app", vscode: "vscode://file/C:/my%20app" },
    { platform: "win32", root: "\\\\studio\\share\\my app", file: "file://studio/share/my%20app", vscode: "vscode://file//studio/share/my%20app" },
  ] as const;
  const paths = [
    { path: "src/../50% #1.MD", encoded: "50%25%20%231.MD", extension: "md" },
    { path: "src/a.JS", extension: "js" },
    { path: "src/.ts", extension: "" },
    { path: "..cache/", extension: "", folder: true },
    { path: "../outside.md", extension: "md", outside: true },
    { path: "../outside/", extension: "", folder: true, outside: true },
    { path: "src/\u009b.md", extension: "md", control: true },
    { path: "src/\x1b/", extension: "", folder: true, control: true },
  ];
  for (const project of projects) for (const mode of ["file", "vscode", "off"]) for (const canOpen of [false, true]) for (const remote of [false, true]) {
    const env = { PDD_KIT_FILE_LINKS: mode, SSH_TTY: remote ? "/dev/pts/1" : undefined, WSL_DISTRO_NAME: "distro" in project ? project.distro : undefined };
    const link = fileLinker(project.root, canOpen, env, project.platform);
    for (const entry of paths) {
      const kind = linkKind(mode, canOpen, remote, !entry.outside, !entry.control, entry.folder ?? false, readableType(entry.extension));
      const target = entry.encoded ?? entry.path;
      const expected = kind === "file" ? `${project.file}/${target}` : kind === "vscode" ? `${project.vscode}/${target}:1` : undefined;
      const context = JSON.stringify({ root: project.root, mode, canOpen, remote, path: entry.path });
      assert.equal(link(entry.path), expected, context);
      const markdown = linkedMarkdown(`[read](${encodeURIComponent(entry.path)})`, "plan.md", link);
      assert.equal(markdown, expected === undefined ? "read" : `[read](<${expected}>)`, context);
      const files = { files: [{ path: entry.path, label: "File", exists: true }] };
      const spans = fileSpans(files, 60, {}, true, 0, undefined, link).flat();
      assert.deepEqual(spans.flatMap(span => span.link ?? []), expected === undefined ? [] : [expected], context);
    }
  }
});

test("a file link opens a document in the default app, and a type a click could run gets none", () => {
  const link = fileLinker("/work/my project", true, local, "linux");
  assert.equal(link("plans/refunds.md"), "file:///work/my%20project/plans/refunds.md");
  assert.equal(link("src/refunds.ts", 12), "file:///work/my%20project/src/refunds.ts");
  assert.equal(link(".github/pdd-kit/"), "file:///work/my%20project/.github/pdd-kit/");
  for (const path of ["src/refunds.js", "scripts/build.sh", "tools/run.cmd", "bin/pdd-kit", "src/main.py"]) assert.equal(link(path), undefined, path);
});

test("a link never leaves the project or carries a control character", () => {
  const link = fileLinker("/work/app", true, local, "linux");
  assert.equal(link("../secrets.md"), undefined);
  assert.equal(link("plans/../../secrets.md"), undefined);
  assert.equal(link("/etc/motd.txt"), undefined);
  assert.equal(link("plans/a\x1b]8;;evil\x1b\\.md"), undefined);
  assert.equal(fileLinker("/work/app\n", true, local, "linux")("readme.md"), undefined);
  assert.equal(link(""), undefined);
  assert.equal(link("..notes.md"), "file:///work/app/..notes.md");
  assert.equal(link("plans/50%#1.md"), "file:///work/app/plans/50%25%231.md");
});

test("PDD_KIT_FILE_LINKS=vscode opens any file in VS Code at its line, and off turns links off", () => {
  const link = fileLinker("/work/app", true, { PDD_KIT_FILE_LINKS: "vscode" }, "linux");
  assert.equal(link("src/refunds.js", 12), "vscode://file/work/app/src/refunds.js:12");
  assert.equal(link("plans/refunds.md"), "vscode://file/work/app/plans/refunds.md:1");
  assert.equal(link(".github/pdd-kit/"), undefined);
  assert.equal(fileLinker("/work/app", true, { PDD_KIT_FILE_LINKS: "off" }, "linux")("a.md"), undefined);
  assert.equal(fileLinker("/work/app", true, { PDD_KIT_FILE_LINKS: "anything" }, "linux")("a.md"), "file:///work/app/a.md");
});

test("with nothing here to open a clicked link, every path stays plain text, in either mode", () => {
  for (const env of [local, { PDD_KIT_FILE_LINKS: "vscode" }]) {
    const link = fileLinker("/work/app", false, env, "linux");
    assert.deepEqual(["plans/a.md", "src/a.ts", ".github/pdd-kit/"].map(path => link(path, 3)), [undefined, undefined, undefined], JSON.stringify(env));
  }
});

test("a TUI that handles the mouse opens links with the system's opener, which macOS and Windows always have", () => {
  assert.equal(tuiOpensLinks({ PATH: "" }, "darwin"), true);
  assert.equal(tuiOpensLinks({ PATH: "" }, "win32"), true);
});

test("on Linux, a TUI that handles the mouse opens links only with xdg-open on PATH", { skip: process.platform === "win32" && "a Linux PATH needs POSIX paths" }, async t => {
  const bin = temporary("pdd-kit-opener-");
  t.after(() => rm(bin, { recursive: true, force: true }));
  assert.equal(tuiOpensLinks({ PATH: bin }, "linux"), false);
  await writeFile(join(bin, "xdg-open"), "#!/bin/sh\n", { mode: 0o755 });
  assert.equal(tuiOpensLinks({ PATH: bin }, "linux"), true);
});

test("files on another machine get no links: over SSH, in a Codespace or a dev container", () => {
  for (const env of [{ SSH_CONNECTION: "10.0.0.1 22 10.0.0.2 22" }, { SSH_TTY: "/dev/pts/1" }, { CODESPACES: "true" }, { REMOTE_CONTAINERS: "true" }]) {
    assert.equal(fileLinker("/work/app", true, env, "linux")("a.md"), undefined, JSON.stringify(env));
  }
});

test("in WSL a file link goes through wsl.localhost for a Windows terminal, and VS Code's terminal keeps the Linux path", () => {
  const wsl = { WSL_DISTRO_NAME: "Ubuntu 24.04" };
  assert.equal(fileLinker("/home/me/app", true, wsl, "linux")("plans/a.md"), "file://wsl.localhost/Ubuntu%2024.04/home/me/app/plans/a.md");
  assert.equal(fileLinker("/home/me/app", true, { ...wsl, TERM_PROGRAM: "vscode" }, "linux")("plans/a.md"), "file:///home/me/app/plans/a.md");
  assert.equal(fileLinker("/home/me/app", true, { ...wsl, PDD_KIT_FILE_LINKS: "vscode" }, "linux")("src/a.ts", 3), "vscode://vscode-remote/wsl+Ubuntu%2024.04/home/me/app/src/a.ts:3");
});

test("folders follow the platform's separators, and Windows drive-relative and stream names are not project files", () => {
  const file = fileLinker("C:\\work\\app", true, local, "win32");
  const code = fileLinker("C:\\work\\app", true, { PDD_KIT_FILE_LINKS: "vscode" }, "win32");
  for (const path of ["docs\\", "docs/.", "docs/sub/.."]) {
    assert.equal(file(path), "file:///C:/work/app/docs/", path);
    assert.equal(code(path), undefined, path);
  }
  for (const path of ["C:notes.md", "D:notes.md", "src/run.cmd:notes.md"]) {
    assert.equal(file(path), undefined, path);
    assert.equal(code(path), undefined, path);
  }
  assert.equal(fileLinker("/work/app", true, { PDD_KIT_FILE_LINKS: "vscode" }, "linux")("docs\\"), "vscode://file/work/app/docs%5C:1");
});

test("on Windows a link names the drive", () => {
  assert.equal(fileLinker("C:\\work\\app", true, local, "win32")("plans/a.md"), "file:///C:/work/app/plans/a.md");
  assert.equal(fileLinker("C:\\work\\app", true, { PDD_KIT_FILE_LINKS: "vscode" }, "win32")("src/a.ts", 3), "vscode://file/C:/work/app/src/a.ts:3");
  assert.equal(fileLinker("C:\\work\\app", true, local, "win32")("..\\b.md"), undefined);
});

const fake: FileLink = (path, line) => path.startsWith("..") || path.endsWith(".js") ? undefined : `link:${path}${line === undefined ? "" : `@${line}`}`;

test("a Markdown file's links to the project point at their files, from its folder or from the top with a leading slash", () => {
  const text = "See [the source](../../src/refunds.ts), [the guide](/docs/guide.md \"Guide\") and [Decisions](#decisions).\n\n## Decisions\n";
  assert.equal(linkedMarkdown(text, "plans/refunds/refund_amount.md", fake, 10), "See [the source](<link:src/refunds.ts>), [the guide](<link:docs/guide.md> \"Guide\") and [Decisions](<link:plans/refunds/refund_amount.md@12>).\n\n## Decisions\n");
  assert.equal(linkedMarkdown("[space](my%20notes.md)", "a.md", fake), "[space](<link:my notes.md>)");
});

test("a Markdown link may have a code label, spaces in an angled path or parentheses in a name", () => {
  const text = "[`spec`](<my spec.md>) [plan](draft(2).md 'title') `[code](other.md)`";
  assert.equal(linkedMarkdown(text, "plans/a.md", fileLinker("/work", true, local, "linux")), "[`spec`](<file:///work/plans/my%20spec.md>) [plan](<file:///work/plans/draft(2).md> 'title') `[code](other.md)`");
  assert.equal(linkedMarkdown(text, "plans/a.md", fileLinker("/work", false, local, "linux")), "`spec` plan `[code](other.md)`");
});

test("explicit file and editor URLs, drive names and decoded controls cannot bypass Markdown's project links", () => {
  const text = "[file](file:///elsewhere/a.md) [editor](vscode://file/elsewhere/a.md) [drive](C:/elsewhere/a.md) [control](%1B/../a.md) [web](https://example.com)";
  for (const mode of ["file", "vscode", "off"]) {
    const link = fileLinker("C:\\work", true, { PDD_KIT_FILE_LINKS: mode }, "win32");
    assert.equal(linkedMarkdown(text, "plans/a.md", link), "file editor drive control [web](https://example.com)", mode);
  }
});

test("web links, images, code and links the linker refuses keep their text, and a refused link loses its target", () => {
  const kept = "[site](https://example.com) ![chart](chart.png) `[code](a.md)`\n```\n[fenced](a.md)\n```";
  assert.equal(linkedMarkdown(kept, "a.md", fake), kept);
  assert.equal(linkedMarkdown("[outside](../../../etc.md) and [script](run.js)", "plans/a.md", fake), "outside and script");
});

test("a step's files are links only where the linker gives one, and only a host that can show links draws them", () => {
  const files = { files: [{ path: "src/refunds.ts", label: "Source", exists: true }, { path: "src/gone.ts", label: "Source", exists: false }, { path: "src/run.js", label: "Script", exists: true }] };
  const linked = fileSpans(files, 60, {}, true, 0, undefined, fake).flat().filter(span => span.link !== undefined);
  assert.deepEqual(linked.map(span => [span.text, span.link]), [["1. src/refunds.ts", "link:src/refunds.ts"]]);
  const preview = { title: "Contracts written and checked", files, card: [], chat: { state: "none" as const } };
  const host = { measure: (text: string) => text.replace(/<[^|]*\|/g, "").replace(/>/g, "").length, fit: (text: string) => text };
  const shown = previewRows(preview, 60, 20, 0, { ...host, hyperlink: (text, url) => `<${url}|${text}>` }, 0, fake);
  assert.ok(shown.some(line => line.includes("<link:src/refunds.ts|1. src/refunds.ts>")), shown.join("\n"));
  assert.ok(previewRows(preview, 60, 20, 0, host, 0, fake).every(line => !line.includes("link:")));
  assert.ok(previewRows(preview, 60, 20, 0, { ...host, hyperlink: (text, url) => `<${url}|${text}>` }, 0).every(line => !line.includes("link:")));
});

async function project(t: TestContext, files: Record<string, string>): Promise<string> {
  const root = temporary("pdd-kit-file-links-");
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

const isolated = Object.fromEntries(["PDD_KIT_FILE_LINKS", "SSH_CONNECTION", "SSH_TTY", "CODESPACES", "REMOTE_CONTAINERS", "WSL_DISTRO_NAME", "TERM_PROGRAM", "ATOMIC_SESSION_ID", "PI_SESSION_ID", "CLAUDE_CODE_SESSION_ID", "COPILOT_AGENT_SESSION_ID", "CODEX_THREAD_ID", "CODEX_SESSION_ID", "FACTORY_SESSION_ID", "KIRO_SESSION_ID", "GEMINI_CLI", "AMP_THREAD_ID", "OPENCODE_SESSION_ID"].map(name => [name, undefined]));

async function openPlanInPanel(t: TestContext, options: { xdgOpen?: boolean; hyperlinks?: boolean; mode?: string } = {}): Promise<{ root: string; preview: string; shown: string }> {
  setVariables(t, { ...isolated, PDD_KIT_FILE_LINKS: options.mode });
  const root = await project(t, {
    "plans/refunds.md": "Status: draft\n\n# Refunds\n\n## Decisions\n\n- **Cap?** **Answer:** the payment. See [the source](../src/refunds.ts) and [the web](https://example.com). [outside](../linked/outside.md) [missing](../missing.md) [script](../run.js/) [alias](../alias.md) [folder](../docs.md) [sources](../src) [decisions](#decisions)\n",
    "src/refunds.ts": "export const refund = 1;\n",
    "run.js": "",
    "docs.md/guide.md": "",
  });
  const outside = await project(t, { "outside.md": "" });
  await symlink(outside, join(root, "linked"), "junction");
  if (process.platform !== "win32") await symlink("run.js", join(root, "alias.md"));
  const err: string[] = [];
  assert.equal(await runTool("progress", "record", ["refunds", "plan.intent", "--project", root], { out: () => undefined, err: text => void err.push(text) }, new AbortController().signal, registry), 0, err.join(""));
  if (options.xdgOpen !== undefined) {
    const bin = join(root, ".bin");
    await mkdir(bin);
    if (options.xdgOpen) await writeFile(join(bin, "xdg-open"), "#!/bin/sh\n", { mode: 0o755 });
    setVariables(t, { PATH: bin });
  }
  let wake = () => {};
  const rendered = () => new Promise<void>(done => void (wake = done));
  let next = rendered();
  const panel = progressPanel(root, {
    measure: text => text.replace(/<[^|]*\|/g, "").replace(/>/g, "").length, fit: text => text,
    requestRender: () => wake(), close: () => {}, isClose: data => data === "\x1b",
    keyOf: data => ({ "\r": "open" } as Record<string, PanelKey>)[data], rows: () => 40, ascii: false,
    renderMarkdown: text => text.split("\n"),
    ...options.hyperlinks === false ? {} : { hyperlink: (text: string, url: string) => `<${url}|${text}>` },
    ...options.xdgOpen === undefined ? {} : { opensLinksItself: true },
  });
  t.after(() => panel.dispose());
  await next;
  next = rendered();
  panel.handleInput("\r");
  await next;
  const preview = await eventually(() => panel.render(100).find(line => line.includes("plans/refunds.md#decisions")), { signal: t.signal });
  next = rendered();
  panel.handleInput("\r");
  await next;
  const shown = await eventually(() => panel.render(100).find(line => line.includes("the source")), { signal: t.signal });
  return { root, preview, shown };
}

test("in the panel a step's files open on a click, and so do the links of a Markdown file it shows", native, async t => {
  const { root, preview, shown } = await openPlanInPanel(t);
  assert.equal(fileURLToPath(/<(file:[^|]+)\|/.exec(preview)![1]!), join(root, "plans", "refunds.md"), preview);
  assert.equal(fileURLToPath(/\]\(<(file:[^>]+)>\)/.exec(shown)![1]!), join(root, "src", "refunds.ts"), shown);
  assert.ok(shown.includes("[the web](https://example.com)"), shown);
});

test("Markdown links use the project's real destinations and types, not a link's extension or a trailing slash", native, async t => {
  const { root, shown } = await openPlanInPanel(t);
  assert.ok(shown.includes("outside missing script alias [folder]"), shown);
  assert.equal(fileURLToPath(/\[folder\]\(<(file:[^>]+)>\)/.exec(shown)![1]!), join(root, "docs.md", "/"));
  assert.equal(fileURLToPath(/\[sources\]\(<(file:[^>]+)>\)/.exec(shown)![1]!), join(root, "src", "/"));
});

test("a step and a link inside its plan open the same Decisions heading in VS Code", native, async t => {
  const { preview, shown } = await openPlanInPanel(t, { mode: "vscode" });
  assert.match(preview, /<vscode:\/\/file.+\/plans\/refunds\.md:5\|1\. plans\/refunds\.md#decisions>/);
  assert.match(shown, /\[decisions\]\(<vscode:\/\/file.+\/plans\/refunds\.md:5>\)/);
});

test("VS Code opens a real project file but not an outside target, missing path or folder named like a file", native, async t => {
  const { shown } = await openPlanInPanel(t, { mode: "vscode" });
  assert.match(shown, /\[the source\]\(<vscode:\/\/file.+\/src\/refunds\.ts:1>\)/);
  assert.ok(shown.includes("outside missing script ") && shown.includes(" folder sources"), shown);
  if (process.platform !== "win32") assert.match(shown, /\[alias\]\(<vscode:\/\/file.+\/run\.js:1>\)/);
});

for (const options of [{ hyperlinks: false }, { mode: "off" }]) {
  test(`the panel passes only the project link's words to Markdown when links are disabled: ${JSON.stringify(options)}`, native, async t => {
    const { preview, shown } = await openPlanInPanel(t, options);
    assert.ok(!preview.includes("<file:") && preview.includes("1. plans/refunds.md#decisions"), preview);
    assert.ok(shown.includes("See the source and [the web](https://example.com)."), shown);
  });
}

const linux = { skip: needsNativeAddon || (process.platform !== "linux" && "macOS and Windows always have an opener") };

test("a TUI that opens links itself links a step's files when xdg-open is on PATH", linux, async t => {
  const { root, preview } = await openPlanInPanel(t, { xdgOpen: true });
  assert.equal(fileURLToPath(/<(file:[^|]+)\|/.exec(preview)![1]!), join(root, "plans", "refunds.md"), preview);
});

test("when the TUI opens links itself and has no opener, a step's files and a plan's links to the project show as plain text", linux, async t => {
  const { preview, shown } = await openPlanInPanel(t, { xdgOpen: false });
  assert.ok(!preview.includes("<file:") && preview.includes("1. plans/refunds.md#decisions"), preview);
  assert.ok(shown.includes("See the source and [the web](https://example.com)."), shown);
});
