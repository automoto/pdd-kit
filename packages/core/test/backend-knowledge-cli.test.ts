import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { shellLine } from "../src/backends/knowledge.ts";
import { registry } from "../src/backends/registry.ts";
import { runTool, toolUsage } from "../src/backends/tool-cli.ts";
import type { ProofBackend } from "../src/backends/types.ts";
import { join } from "node:path";
import { skillsRoot } from "./support/repo.ts";

/** What `pdd-kit tool <args…>` prints and the exit code it returns. */
async function tool(...args: string[]) {
    let out = "", err = "";
    const [backend, name, ...rest] = args;
    const code = await runTool(backend, name, rest, { out: text => { out += text; }, err: text => { err += text; } });
    return { code, out, err };
}

test("pdd-kit tool <backend> knowledge prints the backend's setup and shipping knowledge from its own definition, for pdd-setup and pdd-ship to follow", async () => {
    for (const backend of registry as readonly ProofBackend[]) {
        const { code, out, err } = await tool(backend.id, "knowledge", "src/unit.x");
        assert.equal(code, 0, `${backend.id}: ${err}`);
        assert.ok(out.startsWith(`<backend id="${backend.id}" title="${backend.title}">`), `${backend.id}: ${out.slice(0, 120)}`);
        for (const skill of backend.skills) assert.ok(out.includes(skill), `${backend.id} names its skill ${skill}`);
        assert.ok(out.includes(`Ready check, which must exit 0 before you rely on any result: \`${shellLine(backend.setup.ready)}\``), `${backend.id}: its ready check`);
        for (const command of backend.setup.install) assert.ok(out.includes(`\`${shellLine(command)}\``), `${backend.id}: install ${shellLine(command).slice(0, 60)}`);
        for (const pin of backend.setup.pins) assert.ok(out.includes(`${pin.tool} ${pin.version}`), `${backend.id}: pins ${pin.tool}`);
        assert.ok(out.includes(`root ${backend.setup.layout.root}`), `${backend.id}: its layout`);
        for (const step of [...backend.ci.install, ...backend.ci.steps]) assert.ok(out.includes(`${step.name}: \`${shellLine(step.run)}\``), `${backend.id}: CI ${step.name}`);
        for (const file of backend.ci.files ?? []) assert.ok(out.includes(`- ${file.path}, written by \`${shellLine(file.write)}\`: ${file.describe}.`), `${backend.id}: CI runs the committed ${file.path}`);
        const ci = out.slice(out.indexOf("\nCI, "), out.indexOf("\nOptional tools") === -1 ? undefined : out.indexOf("\nOptional tools"));
        assert.match(ci, /It runs the backend's pinned tools and checks committed in the project, so it works in any repository\./, `${backend.id}: what CI runs`);
        const steps = ci.slice(ci.indexOf("Then each of these"));
        assert.doesNotMatch(steps, /`[^`]*\bpdd-kit tool\b/, `${backend.id}: CI's own steps run without pdd-kit`);
        for (const name of Object.keys(backend.tools)) assert.ok(out.includes(`pdd-kit tool ${backend.id} ${name}`), `${backend.id}: tool ${name}`);
        assert.match(out, /check `[^`]+`; prove `[^`]+`/, `${backend.id}: the unit's runner commands`);
        assert.ok(out.trimEnd().endsWith("</backend>"));
    }
    const verus = (await tool("verus", "knowledge", "src/unit.rs")).out;
    assert.match(verus, /\nCommit these with the verified code, each written by its command outside CI; the steps run them:\n- \.github\/pdd-kit\/trust-gate\.mjs, written by `pdd-kit tool verus trust-gate`: /);
    assert.match(verus, /run the committed \.github\/pdd-kit\/trust-gate\.mjs verus with Node\.js, which passes only when the crate's whole trust account holds: `sh -c '[^`]*node "\$top\/\.github\/pdd-kit\/trust-gate\.mjs" verus --crate \.; fi/);
    assert.match(verus, /spec <the unit's own source file>; spec module, one per crate or package, for outside specs and shared lemmas, <crate>\/src\/verus_specs\.rs; each assumption's reason <crate>, a `\/\/ TRUSTED: <why>` comment directly above each assumption, where it is written/);
    const tla = await tool("tla", "knowledge");
    assert.equal(tla.code, 0, "the source file is optional");
    assert.match(toolUsage(), /knowledge \[<source file>\]/, "the usage names it for every backend");
    assert.equal((await tool("nope", "knowledge")).code, 2);
});

test("pdd-setup and pdd-ship cover every backend from its knowledge: each names every registered backend, a model backend's folder, and pdd-kit tool <backend> knowledge", async () => {
    const { readFile } = await import("node:fs/promises");
    for (const name of ["pdd-setup", "pdd-ship"]) {
        const text = (await readFile(join(skillsRoot, name, "SKILL.md"), "utf8")).replace(/\s+/g, " ");
        const section = text.slice(text.indexOf("`pdd-kit tool <backend> knowledge <source file>`"));
        assert.ok(text.includes("`pdd-kit tool <backend> knowledge <source file>`"), `${name} reads each backend's knowledge`);
        for (const backend of registry) {
            assert.ok(section.includes(`\`${backend.id}\``), `${name} names the backend ${backend.id}`);
            if (!backend.setup.layout.root.startsWith("<")) assert.ok(section.includes(`\`${backend.setup.layout.root}/\``), `${name} names ${backend.id}'s folder ${backend.setup.layout.root}/`);
        }
        assert.doesNotMatch(text, /The rest of this skill is the Verus case/, `${name} treats every backend alike`);
    }
    const setup = (await readFile(join(skillsRoot, "pdd-setup", "SKILL.md"), "utf8")).replace(/\s+/g, " ");
    assert.match(setup, /Setup is complete only when the backend's real check command exits 0 on real code/);
    const ship = (await readFile(join(skillsRoot, "pdd-ship", "SKILL.md"), "utf8")).replace(/\s+/g, " ");
    assert.match(ship, /add the backend's install steps \(cached by the keys it names\) and its check, failing the job on a non-zero exit/);
});
