import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { ToolInstallStop } from "../src/backends/install.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import type { ProofBackend } from "../src/backends/types.ts";
import { accepts, extraction, fakeBackend, model, refuses } from "./support/backends.ts";

const verus = fakeBackend({ id: "verus", languages: ["rust"], supports: refuses(["uses a trait object Verus can't verify"]) });
const pulseCsharp = fakeBackend({ id: "pulse-csharp", languages: ["csharp"], supports: refuses(["PALCS0594: try/catch is not translated"]) });
const pulseC = fakeBackend({ id: "pulse-c", languages: ["c"], supports: accepts(extraction) });
const tla = fakeBackend({ id: "tla", languages: [], supports: accepts(model) });
const backends = [verus, pulseCsharp, pulseC, tla];

/** `pdd-kit tool backend …` in a project of its own, as bin/pdd-kit.mjs splits the line. */
async function which(args: readonly string[], list: readonly ProofBackend[] = backends, root?: string) {
    const project = root ?? temporary("pdd-kit-which-");
    const out: string[] = [];
    const err: string[] = [];
    const [first, ...rest] = [...args, "--root", project];
    const code = await runTool("backend", first, rest, { out: text => out.push(text), err: text => err.push(text) }, new AbortController().signal, list);
    return { code, out: out.join(""), err: err.join("") };
}

test("pdd-kit tool backend names the backend that takes a unit's files, by the language their extension names, with each tool's own refusal, and says how a unit nothing verifies stays a trusted boundary", async () => {
    const csharp = await which(["src/Parser.cs"]);
    assert.equal(csharp.code, 0, csharp.err);
    assert.match(csharp.out, /^Parser \(src\/Parser\.cs, csharp\): no backend verifies it; it stays a trusted boundary with tests\n/);
    assert.match(csharp.out, /pulse-csharp refused it: PALCS0594: try\/catch is not translated\. It names no fallback/);

    const python = await which(["src/ratio.py"]);
    assert.equal(python.code, 0, python.err);
    assert.equal(python.out, "ratio (src/ratio.py, python): no backend verifies it; it stays a trusted boundary with tests\nNo backend verifies python in place, so ratio stays a trusted boundary with tests. If it is a protocol or a state machine, name that subject, and TLA+ checks a model of it.\n");

    const rust = await which(["src/parse.rs::parse_header"]);
    assert.equal(rust.code, 0, rust.err);
    assert.match(rust.out, /^parse_header \(src\/parse\.rs, rust\): no backend verifies it; it stays a trusted boundary with tests\n/);
    assert.match(rust.out, /verus refused it: uses a trait object Verus can't verify\./);

    const protocol = await which(["--subject", "protocol", "--name", "Handshake", "server/handshake.go", "client/handshake.ts"]);
    assert.match(protocol.out, /^Handshake \(server\/handshake\.go, go\): tla, on a model of the code\n/);
});

test("native Lean uses Lake directly without claiming a check or replacing a protocol model", async () => {
    const lean = await which(["Refunds/Limit.lean"]);
    assert.equal(lean.code, 0, lean.err);
    assert.match(lean.out, /use Lean directly with Lake/);
    assert.match(lean.out, /No PDD Kit backend ran or checked this file/);
    const protocol = await which(["--subject", "protocol", "Refunds/Limit.lean"]);
    assert.match(protocol.out, /tla, on a model of the code/);
});

test("pdd-kit tool backend checks a backend the plan or a person chose and never replaces it: a refused choice exits 1 with the tool's reason", async () => {
    const refused = await which(["--backend", "verus", "src/parse.rs"]);
    assert.equal(refused.code, 1);
    assert.equal(refused.out, "");
    assert.match(refused.err, /verus refused it: uses a trait object Verus can't verify\. An explicit choice is never replaced/);

    const taken = await which(["--backend", "pulse-c", "src/parse.rs"]);
    assert.equal(taken.code, 0, taken.err);
    assert.match(taken.out, /^parse \(src\/parse\.rs, rust\): pulse-c, by extraction\nThe plan names pulse-c for parse\./);
});

test("pdd-kit tool backend follows the project's .pdd-kit/backends.json, and refuses one it can't read", async () => {
    const root = temporary("pdd-kit-which-settings-");
    await mkdir(join(root, ".pdd-kit"));
    await writeFile(join(root, ".pdd-kit", "backends.json"), JSON.stringify({ units: { "src/parse.rs": "pulse-c" } }));
    const set = await which(["src/parse.rs"], backends, root);
    assert.equal(set.code, 0, set.err);
    assert.match(set.out, /^parse \(src\/parse\.rs, rust\): pulse-c, by extraction\nThe project setting maps src\/parse\.rs to pulse-c\./);

    await writeFile(join(root, ".pdd-kit", "backends.json"), JSON.stringify({ unit: { "src/parse.rs": "pulse-c" } }));
    const unreadable = await which(["src/parse.rs"], backends, root);
    assert.equal(unreadable.code, 1);
    assert.match(unreadable.err, /backends\.json must be an object with optional "languages" and "units" maps/);
});

test("pdd-kit tool backend stops with the install's own message when a backend's pinned tool can't be installed, and refuses a call it doesn't understand", async () => {
    const offline = fakeBackend({ id: "verus", languages: ["rust"], supports: async () => { throw new ToolInstallStop("verus", "0.2026.11.01", "Installing Verus 0.2026.11.01 failed: github.com refused the download. Allow github.com and objects.githubusercontent.com."); } });
    const stopped = await which(["src/parse.rs"], [offline]);
    assert.equal(stopped.code, 1);
    assert.match(stopped.err, /^backend couldn't answer: Installing Verus 0\.2026\.11\.01 failed: github\.com refused the download\. Allow github\.com and objects\.githubusercontent\.com\.\n$/);

    for (const args of [[], ["--subject", "queue", "src/a.rs"], ["--language"]]) {
        const usage = await which(args);
        assert.equal(usage.code, 2, JSON.stringify(args));
        assert.match(usage.err, /Usage: pdd-kit tool backend /);
    }
});
