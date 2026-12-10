import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdir, readFile, rm, symlink } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { registry } from "../src/backends/registry.ts";
import { asUnit, namedBackend, resolveBackend } from "../src/backends/resolve.ts";
import type { Command, ProofBackend, Resolution } from "../src/backends/types.ts";
import { clampDefinition, clampReport, fakeTools, lemmascriptProject } from "./support/lemmascript-project.ts";
import { javaDirectory, realTlaTools } from "./support/tla-tools.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

const fixture = fileURLToPath(new URL("./fixtures/mixed-backends/", import.meta.url));
const signal = () => AbortSignal.timeout(600_000);
const skipWithoutShell = process.platform === "win32" ? "the fake lsc and lake and the TLC commands are shell scripts" : false;

/** The units of the fixture: the server's credential handshake as a protocol, its pure clamp helper, and the async session refresh around them. */
const units: { name: string; language: string; source: string; files: string[]; subject: string; backend: string }[] = [
    { name: "credential handshake", language: "typescript", source: "src/handshake.ts::respond", files: ["src/handshake.ts"], subject: "protocol", backend: "" },
    { name: "clamp", language: "typescript", source: "src/clamp.ts::clamp", files: ["src/clamp.ts"], subject: "pure-function", backend: "" },
    { name: "session refresh", language: "typescript", source: "src/session.ts::refreshSession", files: ["src/session.ts"], subject: "stateful-or-async", backend: "" },
];

/** A copy of tests/fixtures/mixed-backends with the fake lsc's answers for its LemmaScript unit. */
async function mixedProject(): Promise<string> {
    const files: Record<string, string> = {};
    for (const entry of await readdir(fixture, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const path = join(entry.parentPath, entry.name);
        files[path.slice(fixture.length).split("\\").join("/")] = await readFile(path, "utf8");
    }
    const sessionReport = { functions: [{ name: "refreshSession", line: 3, params: [{ name: "token", tsType: "string" }, { name: "fetchToken", tsType: "Fetch" }, { name: "attempts", tsType: "number" }], returnType: "Promise<string | undefined>", requires: [], ensures: [], contract: [] }], externs: [] };
    return lemmascriptProject({ files, units: {
        "src/clamp.ts": { report: clampReport, gen: { "src/clamp.def.lean": clampDefinition } },
        "src/session.ts": { report: sessionReport, refuse: "Unsupported expression: await fetchToken(token)" },
    } });
}

const chosen = (resolutions: readonly Resolution[]) => resolutions.map(resolution => resolution.backend === null
    ? [resolution.unit, null]
    : [resolution.unit, resolution.backend, resolution.relation, resolution.chosenBy]);

async function resolveFixture(cwd: string): Promise<Resolution[]> {
    const restore = await fakeTools();
    try {
        const resolutions: Resolution[] = [];
        for (const unit of units) resolutions.push(await resolveBackend(asUnit(unit), {}, namedBackend(unit.backend, registry), signal(), registry, cwd));
        return resolutions;
    } finally {
        restore();
    }
}

test("one project mixes backends by what each unit is: a TLA+ protocol unit, a LemmaScript pure function, and async code LemmaScript refuses as a trusted boundary, each resolved by its own rule", { skip: skipWithoutShell || needsNativeAddon }, async t => {
    const cwd = await mixedProject();
    t.after(() => rm(cwd, { recursive: true, force: true }));
    const resolutions = await resolveFixture(cwd);
    assert.deepEqual(chosen(resolutions), [
        ["credential handshake", "tla", "model", "unit-subject"],
        ["clamp", "lemmascript", "in-place", "language-default"],
        ["session refresh", null],
    ]);
    assert.deepEqual(resolutions.map(resolution => resolution.why), [
        "credential handshake is a protocol between several actors, whose guarantees hold over every interleaving its model checker explores, so it goes to tla. TLC checks its model in models/tla/CredentialHandshake, and replaying the real code's traces into TLC checks the model against the code.",
        "clamp is a pure function, which its language's own backend verifies in place. lemmascript is the default backend for javascript.",
        "session refresh is stateful or async code, which its language's own backend proves in place when its tool accepts the code. lemmascript is the default backend for javascript. lemmascript refused it: lsc gen --backend=lean refuses src/session.ts: Unsupported expression: await fetchToken(token). It names no fallback, so no backend verifies this unit: it stays a trusted boundary with tests.",
    ], "each unit gets one line: its backend and why");
});

test("the mixed project's verified units each run their own checker in the same worktree: TLC on the protocol's model, lsc and lake on the TypeScript", { skip: skipWithoutShell || needsNativeAddon, timeout: 900_000 }, async t => {
    const tools = await realTlaTools(t);
    if (tools === undefined) return;
    const cwd = await mixedProject();
    t.after(() => rm(cwd, { recursive: true, force: true }));
    const resolutions = await resolveFixture(cwd);
    const restore = await fakeTools();
    process.env.PATH = `${process.env.PATH}${delimiter}${javaDirectory()}`;
    // One tools folder for both: the fake lsc fakeTools installs, and the real TLA+ tools, linked in from theirs.
    for (const tool of await readdir(tools)) await symlink(join(tools, tool), join(process.env.PDD_KIT_TOOLS_HOME!, tool));
    try {
        for (const id of new Set(resolutions.flatMap(resolution => resolution.backend === null ? [] : [resolution.backend]))) await (registry as readonly ProofBackend[]).find(backend => backend.id === id)?.ensureTool?.(cwd, signal());
        const run = (command: Command) => spawnSync(command.argv[0]!, command.argv.slice(1), { cwd: join(cwd, command.cwd ?? "."), encoding: "utf8", env: process.env, timeout: 600_000 });
        const ran = resolutions.flatMap((resolution, index) => {
            const backend = registry.find(entry => entry.id === resolution.backend);
            return backend === undefined ? [] : [{ backend: backend.id, result: run(backend.commands.prove(asUnit(units[index]!))) }];
        });
        for (const { backend, result } of ran) assert.equal(result.status, 0, `${backend}: ${result.stdout}${result.stderr}`);
        const [handshake, clamp] = ran.map(({ result }) => result.stdout);
        assert.match(handshake!, /== TLC on models\/tla\/CredentialHandshake\/MCCredentialHandshake\.tla/);
        assert.match(handshake!, /== TLC on models\/tla\/CredentialHandshake\/CredentialHandshakeSpots\.tla/);
        assert.equal(handshake!.match(/^Model checking completed\. No error has been found\.$/gm)?.length, 2);
        assert.match(clamp!, /Built .*clamp\.def/);
    } finally {
        restore();
    }
});
