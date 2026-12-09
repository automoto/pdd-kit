import "./support/setup.ts";
import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { filesOnDisk } from "../src/backends/planned.ts";
import { asUnit, BackendResolutionStop, resolveBackend } from "../src/backends/resolve.ts";
import { palPin } from "../src/backends/pulse-c/pal.ts";
import { palcsPin } from "../src/backends/pulse-csharp/setup.ts";
import type { Resolution } from "../src/backends/types.ts";
import { fakeVerus } from "./support/fake-verus.ts";
import { calls, fakeTools, inProject, lemmascriptProject } from "./support/lemmascript-project.ts";
import { needsNativeAddon } from "./support/native-addon.ts";

// A plan for new verified code names the files it will create. They are the plan's outputs, not inputs a backend can
// read, so they never refuse the unit; only the files the project already has are judged.

const fixtures = fileURLToPath(new URL("./fixtures/", import.meta.url));
const signal = () => AbortSignal.timeout(120_000);
const skipOnWindows = process.platform === "win32" ? "the fake PAL and palcs are shell scripts" : false;
const crateFiles = ["verified/verus/Cargo.toml", "verified/verus/rust-toolchain.toml", "verified/verus/Cargo.lock"];

type SelectionUnit = { name: string; language: string; source: string; files: readonly string[]; subject?: string; backend?: string };

/** Each unit's backend, resolved in the project at `cwd`: the unit's own choice first, as a plan names it. */
async function selectBackends(cwd: string, units: readonly SelectionUnit[], signal: AbortSignal): Promise<{ resolutions: Resolution[] }> {
    const resolutions: Resolution[] = [];
    for (const unit of units) resolutions.push(await resolveBackend(asUnit(unit), {}, unit.backend, signal, undefined, cwd));
    return { resolutions };
}

/** A repository with no verified/ folder and nothing the plan names, as a project gets before its first plan. */
async function freshRepository(t: TestContext): Promise<string> {
    const cwd = await mkdtemp(join(tmpdir(), "pdd-kit-planned-files-"));
    t.after(() => rm(cwd, { recursive: true, force: true }));
    return cwd;
}

async function put(cwd: string, path: string, text: string) {
    await mkdir(join(cwd, path, ".."), { recursive: true });
    await writeFile(join(cwd, path), text);
}

/** Sets an environment variable for one test, restored after it. */
function environment(t: TestContext, name: string, value: string) {
    const saved = process.env[name];
    process.env[name] = value;
    t.after(() => {
        if (saved === undefined) delete process.env[name];
        else process.env[name] = saved;
    });
}

/** A built PAL and palcs, as pdd-setup leaves them: the fakes the backend tests run, with PAL's argv logged to `palLog`. */
async function builtTools(t: TestContext): Promise<{ palLog: string }> {
    const root = await mkdtemp(join(tmpdir(), "pdd-kit-planned-tools-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const wrapper = (script: string) => `#!/bin/sh\nexec "${process.execPath}" "${join(fixtures, script)}" "$@"\n`;
    const pal = join(root, "pal", "target", "debug", "pal");
    const palcs = join(root, "pal-csharp", "src", "Pal.Tool", "bin", "Debug", "net10.0", "palcs");
    for (const [file, script] of [[pal, "pulse-c/fake-pal.mjs"], [palcs, "pulse-csharp/fake-palcs.mjs"]] as const) {
        await mkdir(join(file, ".."), { recursive: true });
        await writeFile(file, wrapper(script));
        await chmod(file, 0o755);
    }
    await mkdir(join(root, "pal", "test"), { recursive: true });
    await writeFile(join(root, "pal", "test", "pal.h"), "#pragma once\n");
    for (const [home, commit] of [[join(root, "pal"), palPin.version], [join(root, "pal-csharp"), palcsPin.version]] as const) {
        await mkdir(join(home, ".git"), { recursive: true });
        await writeFile(join(home, ".git", "HEAD"), `${commit}\n`);
    }
    const palLog = join(root, "pal.log");
    environment(t, "PDD_KIT_PAL_HOME", join(root, "pal"));
    environment(t, "PDD_KIT_PALCS_HOME", join(root, "pal-csharp"));
    environment(t, "FAKE_PAL_LOG", palLog);
    return { palLog };
}

const resolved = (resolution: Resolution | undefined) => resolution && {
    unit: resolution.unit, backend: resolution.backend, ...("relation" in resolution ? { relation: resolution.relation, chosenBy: resolution.chosenBy } : {}),
};

test("in a repository with no verified/ yet, a unit whose files the plan will create resolves to the backend the plan names, for every backend", { skip: skipOnWindows }, async t => {
    const cwd = await freshRepository(t);
    await builtTools(t);
    const units: SelectionUnit[] = [
        { name: "clamp_ratio", language: "rust", backend: "verus", source: "verified/verus/src/clamp_ratio.rs::clamp_ratio", files: ["verified/verus/src/clamp_ratio.rs", "verified/verus/src/lib.rs", ...crateFiles] },
        { name: "handshake", language: "python", subject: "protocol", backend: "tla", source: "src/handshake.py::respond", files: ["src/handshake.py"] },
        { name: "clamp", language: "typescript", backend: "lemmascript", source: "src/clamp.ts::clamp", files: ["src/clamp.ts"] },
        { name: "inc", language: "c", backend: "pulse-c", source: "src/inc.c::inc", files: ["src/inc.c", "src/inc.h"] },
        { name: "Counter", language: "csharp", backend: "pulse-csharp", source: "src/Counter/Counter.cs::Inc", files: ["src/Counter/Counter.cs", "src/Counter/Counter.csproj"] },
    ];
    const { resolutions } = await selectBackends(cwd, units, signal());
    assert.deepEqual(resolutions.map(resolved), [
        { unit: "clamp_ratio", backend: "verus", relation: "in-place", chosenBy: "plan-override" },
        { unit: "handshake", backend: "tla", relation: "model", chosenBy: "plan-override" },
        { unit: "clamp", backend: "lemmascript", relation: "in-place", chosenBy: "plan-override" },
        { unit: "inc", backend: "pulse-c", relation: "in-place", chosenBy: "plan-override" },
        { unit: "Counter", backend: "pulse-csharp", relation: "in-place", chosenBy: "plan-override" },
    ]);
    const { resolutions: defaults } = await selectBackends(cwd, units.map(({ backend: _, ...unit }) => unit), signal());
    assert.deepEqual(defaults.map(resolution => resolution.backend), ["verus", "tla", "lemmascript", "pulse-c", "pulse-csharp"], "a language default or a subject takes new code the same way, with no fallback");
});

test("a unit with files the project has and files the plan will create is judged by the files it has: a Verus crate's own files are part of it, and an existing file Verus rejects still refuses the unit", async t => {
    const cwd = await freshRepository(t);
    const { log } = await fakeVerus(t);
    await put(cwd, "verified/verus/Cargo.toml", "[package]\nname = \"clamp\"\nversion = \"0.1.0\"\nedition = \"2021\"\n");
    await put(cwd, "verified/verus/rust-toolchain.toml", "[toolchain]\nchannel = \"1.88.0\"\n");
    await put(cwd, "verified/verus/src/lib.rs", "pub mod clamp_ratio;\n");
    const unit = (files: readonly string[]): SelectionUnit => ({ name: "clamp_ratio", language: "rust", backend: "verus", source: "verified/verus/src/clamp_ratio.rs::clamp_ratio", files });

    const { resolutions } = await selectBackends(cwd, [unit(["verified/verus/src/clamp_ratio.rs", "verified/verus/src/lib.rs", ...crateFiles])], signal());
    assert.deepEqual(resolutions.map(resolved), [{ unit: "clamp_ratio", backend: "verus", relation: "in-place", chosenBy: "plan-override" }]);

    await put(cwd, "verified/verus/src/serve.rs", "pub fn serve() { let _ = async { 1 }; } // fake-verus: Verus does not currently support coroutine types\n");
    await assert.rejects(selectBackends(cwd, [unit(["verified/verus/src/clamp_ratio.rs", "verified/verus/src/serve.rs", ...crateFiles])], signal()), (error: unknown) => {
        assert.ok(error instanceof BackendResolutionStop);
        assert.match(error.message, /verus refused it: verified\/verus\/src\/serve\.rs:1: Verus says "Verus does not currently support coroutine types"\./);
        assert.doesNotMatch(error.message, /clamp_ratio\.rs|Cargo|rust-toolchain/, "neither the planned file nor the crate's own files are a reason");
        return true;
    });
    const asked = (await readFile(log, "utf8")).trim().split("\n").map(line => JSON.parse(line) as string[]);
    assert.deepEqual(asked.map(argv => argv.slice(0, 2)), [["--crate-type=lib", "--no-verify"], ["--crate-type=lib", "--no-verify"]], "Verus was asked about lib.rs in the first run and serve.rs in the second, never about the planned clamp_ratio.rs");
});

test("the real refusals stay: an existing file in another language, a unit in a language the named backend doesn't verify, and a Verus unit with no Rust source", async t => {
    const cwd = await freshRepository(t);
    await put(cwd, "src/ratio.py", "def ratio(a, b):\n    return a / b\n");
    await put(cwd, "src/clamp.js", "export function clamp(x) { return x; }\n");

    const stop = (pattern: RegExp) => (error: unknown) => error instanceof BackendResolutionStop && pattern.test(error.message);
    await assert.rejects(selectBackends(cwd, [{ name: "ratio", language: "rust", backend: "verus", source: "src/ratio.py::ratio", files: ["src/ratio.py", "verified/verus/src/lib.rs"] }], signal()),
        stop(/verus refused it: src\/ratio\.py isn't a Rust source file\./));
    await assert.rejects(selectBackends(cwd, [{ name: "ratio", language: "python", backend: "verus", source: "verified/verus/src/ratio.rs::ratio", files: ["verified/verus/src/ratio.rs"] }], signal()),
        stop(/ratio is python, and Verus verifies Rust only/));
    await assert.rejects(selectBackends(cwd, [{ name: "ratio", language: "rust", backend: "verus", source: "verified/verus/Cargo.toml", files: crateFiles }], signal()),
        stop(/ratio names no Rust source file/));
    await assert.rejects(selectBackends(cwd, [{ name: "clamp", language: "javascript", backend: "lemmascript", source: "src/clamp.js::clamp", files: ["src/clamp.js"] }], signal()),
        stop(/src\/clamp\.js is JavaScript, and LemmaScript reads TypeScript only/));
});

test("lsc reads only the TypeScript the project has; a module the plan will create beside it is not handed to it", { skip: skipOnWindows || needsNativeAddon }, async t => {
    const cwd = await lemmascriptProject();
    t.after(() => rm(cwd, { recursive: true, force: true }));
    t.after(await fakeTools());
    const { resolutions } = await inProject(cwd, () => selectBackends(cwd, [{ name: "clamp", language: "typescript", backend: "lemmascript", source: "src/clamp.ts::clamp", files: ["src/clamp.ts", "src/clamp_ratio.ts"] }], signal()));
    assert.deepEqual(resolutions.map(resolved), [{ unit: "clamp", backend: "lemmascript", relation: "in-place", chosenBy: "plan-override" }]);
    const lsc = await calls(cwd);
    assert.ok(lsc.length && lsc.some(call => call.includes("clamp.ts")) && !lsc.some(call => call.includes("clamp_ratio")), lsc.join("\n"));
});

test("PAL surveys only the C files the project has; the ones the plan will create are not handed to it", { skip: skipOnWindows }, async t => {
    const cwd = await freshRepository(t);
    const { palLog } = await builtTools(t);
    await put(cwd, "src/inc.c", "#include <stdint.h>\nint32_t inc(int32_t x) { return x + 1; }\n");
    const { resolutions } = await selectBackends(cwd, [{ name: "inc", language: "c", backend: "pulse-c", source: "src/inc.c::inc", files: ["src/inc.c", "src/dec.c"] }], signal());
    assert.deepEqual(resolutions.map(resolved), [{ unit: "inc", backend: "pulse-c", relation: "in-place", chosenBy: "plan-override" }]);
    const surveyed = (await readFile(palLog, "utf8")).trim().split("\n").map(line => JSON.parse(line) as string[]);
    assert.equal(surveyed.length, 1);
    assert.ok(surveyed[0]!.includes(join(cwd, "src/inc.c")) && !surveyed[0]!.some(arg => arg.endsWith("dec.c")), surveyed[0]!.join(" "));
});

test("a path under a file is never planned, on any platform, while a path under a folder the plan will create is", async t => {
    const cwd = await freshRepository(t);
    await put(cwd, "src/increment.rs", "fn increment() {}\n");
    // Windows answers ENOENT for src/increment.rs/inner.rs, where Linux and macOS answer ENOTDIR.
    assert.deepEqual(await filesOnDisk(["src/increment.rs", "src/increment.rs/inner.rs", "src/increment.rs/deeper/mod.rs", "src/new/mod.rs", "spec/nowhere.rs"], cwd), {
        existing: ["src/increment.rs", "src/increment.rs/inner.rs", "src/increment.rs/deeper/mod.rs"],
        planned: ["src/new/mod.rs", "spec/nowhere.rs"],
    });
});
