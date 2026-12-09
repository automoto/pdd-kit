import "./support/setup.ts";
import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";

import { installRemedy, onPath, pinnedToolHome, ToolInstallStop, toolsHome, type PinnedTool } from "../src/backends/install.ts";
import { lscPin, lscTool } from "../src/backends/lemmascript/lsc.ts";

const signal = () => AbortSignal.timeout(60_000);

/** An online session with a fresh tools folder, both restored after the test. */
async function online(t: TestContext): Promise<string> {
    const tools = await mkdtemp(join(tmpdir(), "pdd-kit-install-"));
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

/** A tool whose install writes `tool` holding its version and counts each install in `counter`; `fail` makes the install exit 3. */
const tool = (counter: string, options: { relocatable?: boolean; fail?: boolean } = {}): PinnedTool => ({
    tool: "widget",
    version: "1.2.3",
    installed: async dir => (await readFile(join(dir, "tool"), "utf8").catch(() => "")).trim() === "1.2.3",
    install: () => [{ argv: ["sh", "-c", options.fail ? `echo x >> "$1"; echo 'no route to host' >&2; exit 3` : 'echo x >> "$1"; echo 1.2.3 > tool', "sh", counter] }],
    hosts: ["widgets.example.org"],
    relocatable: options.relocatable ?? true,
});

test("a tool that isn't in pdd-kit's tools folder is installed into <tools>/<tool>/<version> with a mark naming it, and a later run reuses that copy without installing again", async t => {
    const tools = await online(t);
    const counter = join(tools, "installs");
    for (const relocatable of [true, false]) {
        await rm(join(tools, "widget"), { recursive: true, force: true });
        await rm(counter, { force: true });
        const first = await pinnedToolHome(tool(counter, { relocatable }), signal());
        assert.equal(first, join(toolsHome(), "widget", "1.2.3"));
        const mark = JSON.parse(await readFile(join(first, ".pdd-kit-tool.json"), "utf8")) as { tool: string; version: string; id: string };
        assert.deepEqual([mark.tool, mark.version], ["widget", "1.2.3"]);
        assert.match(mark.id, /^[0-9a-f-]{36}$/);
        assert.equal(await pinnedToolHome(tool(counter, { relocatable }), signal()), first);
        assert.equal((await readFile(counter, "utf8")).trim().split("\n").length, 1, `installed once (relocatable: ${relocatable})`);
    }
});

test("an install into a tool's folder that was there already leaves it unmarked, and keeps what was in it", async t => {
    const tools = await online(t);
    const dir = join(tools, "widget", "1.2.3");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "notes.md"), "mine\n");
    assert.equal(await pinnedToolHome(tool(join(tools, "installs"), { relocatable: false }), signal()), dir);
    assert.equal(await readFile(join(dir, "notes.md"), "utf8"), "mine\n");
    await assert.rejects(access(join(dir, ".pdd-kit-tool.json")), { code: "ENOENT" });
});

test("an install that fails stops with the tool, its version, the command and its error, and the hosts to allow; it leaves no half-made copy to be taken for the tool", async t => {
    const tools = await online(t);
    await assert.rejects(pinnedToolHome(tool(join(tools, "installs"), { fail: true }), signal()), (error: unknown) => {
        assert.ok(error instanceof ToolInstallStop);
        assert.deepEqual([error.tool, error.version], ["widget", "1.2.3"]);
        assert.match(error.message, /^widget 1\.2\.3 isn't installed, and installing it into .*widget[\\/]1\.2\.3 failed: `sh -c .*` exited 3: no route to host\. (?:This is Windows, .* such as in WSL\. )?Its install downloads from widgets\.example\.org: when a network or sandbox blocks them, allow them; otherwise check the network, or install it with pdd-setup\. Then run this again\.$/);
        return true;
    });
    await assert.rejects(access(join(tools, "widget", "1.2.3")), { code: "ENOENT" });
});

test("an offline session installs nothing and says what is missing", async t => {
    await online(t);
    process.env.ATOMIC_OFFLINE = "1";
    await assert.rejects(pinnedToolHome(tool("/nonexistent"), signal()), /^ToolInstallStop: widget 1\.2\.3 isn't installed in .*, and this session is offline \(ATOMIC_OFFLINE or PI_OFFLINE is set\), so pdd-kit downloads nothing: install it with pdd-setup, or run online\.$/);
});

test("lsc is installed as the pinned lemmascript npm package in a folder of its own", () => {
    assert.deepEqual(lscTool.install("x").map(command => command.argv), [["npm", "install", "--prefix", ".", "--no-save", "--no-audit", "--no-fund", `lemmascript@${lscPin.version}`]]);
    assert.deepEqual(lscTool.hosts, ["registry.npmjs.org"]);
});

test("a failed install on Windows says the failure quoted may be the tool itself not installing on Windows, and to check the unit on Linux; elsewhere it says only what to allow", () => {
    const widget = { tool: "pal", version: "124d56f8", hosts: ["github.com", "apt.llvm.org"] };
    const linux = installRemedy(widget, "linux");
    assert.equal(linux, "Its install downloads from github.com, apt.llvm.org: when a network or sandbox blocks them, allow them; otherwise check the network, or install it with pdd-setup. Then run this again.");
    const windows = installRemedy(widget, "win32");
    assert.ok(windows.startsWith("This is Windows, and its install ran here as it is: when what it said is pal 124d56f8 itself not installing on Windows, check this unit on Linux, such as in WSL. "), windows);
    assert.ok(windows.endsWith(linux), "and what to allow, when it was the network");
});

// Each session start puts pdd-kit's bin folder on the PATH again, in one process for as long as it runs.
test("a folder put on the PATH again stays there once, first, with every other entry kept in order", t => {
    const saved = process.env.PATH;
    t.after(() => { process.env.PATH = saved; });
    process.env.PATH = ["/usr/local/bin", "/opt/pdd-kit/bin", "", "/usr/bin"].join(delimiter);
    onPath("/opt/pdd-kit/bin");
    onPath("/opt/pdd-kit/bin");
    assert.equal(process.env.PATH, ["/opt/pdd-kit/bin", "/usr/local/bin", "/usr/bin"].join(delimiter));
});
