import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, test } from "node:test";

import { pinnedToolHome, platformOf, type PinnedTool } from "../packages/core/src/backends/install.ts";
import { verusBundleName, verusInstallLines } from "../packages/core/src/backends/verus/account.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";
import { zip } from "../packages/core/test/support/zip.ts";
import { skip, world } from "../packages/setup/test/world.ts";

// A tool's folder is PDD Kit's only when its `.pdd-kit-tool.json` is, byte for byte, the one line every install of PDD
// Kit's writes: `{"tool":"<tool>","version":"<version>","id":"<id>"}` and a newline. Three places decide it: the Verus
// install script, which repairs such a folder under a new mark; the core's install of a tool in place, which does the
// same; and `pdd-kit uninstall --purge`, which removes such a folder. Each round of review found a mark two of them read
// differently (a record inside other text, a record nested in another, the same record indented), so every place reads
// every mark below, and they all agree.

const scratch = temporary("pdd-kit-tool-mark-");
after(() => rmSync(scratch, { recursive: true, force: true }));

const version = "0.2099.01.01.0000000";
const record = (fields: Record<string, unknown>) => `${JSON.stringify(fields)}\n`;
const canonical = record({ tool: "verus", version, id: "0123abcd-ef45" });

/** Each mark, and whether it makes the folder PDD Kit's. */
const marks: [string, string, boolean][] = [
  ["the record the install script writes", canonical, true],
  ["the record the core's install writes", record({ tool: "verus", version, id: randomUUID() }), true],
  ["the record indented", `${JSON.stringify({ tool: "verus", version, id: "0123abcd" }, null, 2)}\n`, false],
  ["the record's keys in another order", record({ version, tool: "verus", id: "0123abcd" }), false],
  ["the record with another key", record({ tool: "verus", version, id: "0123abcd", note: "mine" }), false],
  ["another version's record holding this version's as `previous`", record({ tool: "verus", version: "0.1", id: "theirs", previous: { tool: "verus", version, id: "0123abcd" } }), false],
  ["the record inside other text on its line", `{"note":"x"}${canonical}`, false],
  ["the record and a second line", `${canonical}{"note":"a second line"}\n`, false],
  ["the record and then another version", `{"tool":"verus","version":"${version}","id":"0123abcd","version":"0.1"}\n`, false],
  ["another version's record", record({ tool: "verus", version: "0.1", id: "0123abcd" }), false],
  ["another tool's record", record({ tool: "lean", version, id: "0123abcd" }), false],
  ["an id that isn't lowercase hex", record({ tool: "verus", version, id: "ABC\"D" }), false],
  ["an empty file", "", false],
  ["the record after a byte order mark", `\uFEFF${canonical}`, false],
  ["the record ending with CRLF", canonical.replace(/\n$/, "\r\n"), false],
  ["the record without its newline", canonical.replace(/\n$/, ""), false],
];

/** The folder this machine's Verus bundle unpacks to, such as `verus-x86-linux`. */
const bundle = `verus-${verusBundleName()}`;

/** A folder at `dir` holding a broken tool and `mark` as its mark. */
function placeFolder(dir: string, mark: string): string {
  mkdirSync(join(dir, ".verus", bundle), { recursive: true });
  writeFileSync(join(dir, ".verus", bundle, "verus"), "broken\n");
  writeFileSync(join(dir, ".pdd-kit-tool.json"), mark);
  return join(dir, ".pdd-kit-tool.json");
}

let folders = 0;
const fresh = (name: string) => join(scratch, `${name}-${folders++}`);

// The Verus install script, against a release whose pin is a local zip.
const releases = join(scratch, "releases");
mkdirSync(join(releases, "release", version), { recursive: true });
const archive = zip([{ name: `${bundle}/verus`, content: "#!/bin/sh\nexit 0\n", mode: 0o100755 }]);
writeFileSync(join(releases, "release", version, `verus-${version}-${verusBundleName()}.zip`), archive);
const release = { version, sha256: { [platformOf()]: createHash("sha256").update(archive).digest("hex") } };

/** Runs the Verus install script with pdd-kit's tools folder at `tools`. */
function installVerus(tools: string, home = fresh("home")) {
  mkdirSync(home, { recursive: true });
  const tmp = fresh("tmp");
  mkdirSync(tmp);
  const env = { PATH: "/usr/bin:/bin", HOME: home, TMPDIR: tmp, PDD_KIT_TOOLS_HOME: tools, VERUS_RELEASES_URL: pathToFileURL(releases).href };
  const ran = spawnSync("/bin/sh", ["-c", verusInstallLines(release).join("\n")], { env, encoding: "utf8" });
  assert.equal(ran.status, 0, ran.stderr);
}

/** Whether the install script took the folder as PDD Kit's: it repaired it under a new mark. */
function scriptOwns(mark: string): boolean {
  const tools = fresh("tools");
  const file = placeFolder(join(tools, "verus", version), mark);
  installVerus(tools);
  return readFileSync(file, "utf8") !== mark;
}

/** Whether the core's install of `name` at `at` in place took the folder as PDD Kit's: it repaired it under a new mark. */
async function coreOwns(mark: string, name = "verus", at = version): Promise<boolean> {
  const tools = fresh("core-tools");
  const file = placeFolder(join(tools, name, at), mark);
  const tool: PinnedTool = {
    tool: name,
    version: at,
    installed: async dir => existsSync(join(dir, "tool")) && readFileSync(join(dir, "tool"), "utf8") === version,
    install: () => [{ argv: ["sh", "-c", `printf %s ${version} > tool`] }],
    hosts: ["example.org"],
    relocatable: false,
  };
  const saved = { home: process.env.PDD_KIT_TOOLS_HOME, atomic: process.env.ATOMIC_OFFLINE, pi: process.env.PI_OFFLINE };
  process.env.PDD_KIT_TOOLS_HOME = tools;
  delete process.env.ATOMIC_OFFLINE;
  delete process.env.PI_OFFLINE;
  try {
    await pinnedToolHome(tool, new AbortController().signal);
  } finally {
    for (const [name, value] of [["PDD_KIT_TOOLS_HOME", saved.home], ["ATOMIC_OFFLINE", saved.atomic], ["PI_OFFLINE", saved.pi]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
  return readFileSync(file, "utf8") !== mark;
}

/** Whether `pdd-kit uninstall --purge` lists the folder of `name` at `at` among what it removes. */
async function purgeOwns(mark: string, name = "verus", at = version): Promise<boolean> {
  const w = world([]);
  const folder = join(w.home, ".pdd-kit", "tools", name, at);
  placeFolder(folder, mark);
  const { status, out } = await w.uninstall(["--purge", "--dry-run"]);
  assert.equal(status, 0, out);
  return new RegExp(`^  ${folder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\(`, "m").test(out);
}

test("the install script, the core's install in place, and uninstall --purge take the same marks as PDD Kit's, and only the record an install writes", { skip }, async () => {
  for (const [what, mark, owned] of marks) {
    assert.deepEqual({ script: scriptOwns(mark), core: await coreOwns(mark), purge: await purgeOwns(mark) }, { script: owned, core: owned, purge: owned }, what);
  }
});

// A name or version outside printable ASCII without `"` or `\` gets no mark: JSON.stringify would write a tab as `\t`,
// which a reader of the raw record took, and a quote as `\"`, which none did. So the core's install refuses such a tool
// before it writes anything, and no reader takes its folder as PDD Kit's, whatever record its mark holds.
test("a tool whose name or version holds a tab or a quote is never PDD Kit's: the core's install refuses it, and uninstall --purge never lists its folder for removal", { skip }, async () => {
  for (const [name, at] of [["ve\trus", version], ["ve\"rus", version], ["verus", "0.1\t2"]] as const) {
    const mark = record({ tool: name, version: at, id: "0123abcd" });
    await assert.rejects(coreOwns(mark, name, at), (error: Error) => error.name === "ToolInstallStop" && /marks the folders it installs only for a tool name and version of printable ASCII without/.test(error.message), JSON.stringify(name + at));
    assert.equal(await purgeOwns(mark, name, at), false, JSON.stringify(name + at));
  }
});

// The first finding: a repair kept the folder's old mark, so an uninstall that listed the folder while the repair ran
// removed the repaired tool.
test("a repair of PDD Kit's folder while uninstall --purge asks keeps the repaired tool", { skip }, async () => {
  const w = world([]);
  const tools = join(w.home, ".pdd-kit", "tools");
  const folder = join(tools, "verus", version);
  placeFolder(folder, canonical);
  const { status, out } = await w.uninstall(["--purge"], () => {
    installVerus(tools, w.home);
    return "purge";
  });
  assert.equal(status, 0, out);
  assert.equal(readFileSync(join(folder, ".verus", bundle, "verus"), "utf8"), "#!/bin/sh\nexit 0\n");
});
