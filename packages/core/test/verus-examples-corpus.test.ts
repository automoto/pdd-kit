import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

import { toolsHome } from "../src/backends/install.ts";
import { sourceCheckout, sourceFolder } from "../src/backends/source.ts";
import { spawnCommand, trustAccount } from "../src/backends/verus/account.ts";
import { verusRelease } from "../src/backends/verus/release.ts";
import { verusToolSource } from "../src/backends/verus/sources.ts";
import { ownTargetDir } from "./support/cargo-target.ts";

const execFileAsync = promisify(execFile);
const realVerus = process.env.PDD_VERUS_BIN === undefined ? "set PDD_VERUS_BIN to the verus binary of an unpacked release bundle to run tests against real Verus" : false;

/** The folders of examples Verus's own test suite verifies (source/rust_verify_test/tests/examples.rs), integer_ring aside, which needs Singular. */
const exampleFolders = [".", "guide", "resource", "state_machines", "summer_school", "state_machines/tutorial", "state_machines/reference-examples", "std_test", "cuckoo_hash_table", "iterators"];
/** The first-line commands of examples.rs under which an example verifies. */
const verifies = new Set(["expect-success", "expect-warnings", "no-report-long-running"]);
/** What the erasure check prints for a difference between what the build compiles and what the verifier checks. */
const finding = /^(?:COMPILED ONLY FOR THE VERIFIER|COMPILED OUT UNDER THE VERIFIER|RUNS IN THE SPEC MODULE|RE-EXPORT FROM THE SPEC MODULE|UNEXPANDED|BUILD SCRIPT|MACRO IN THE SPEC MODULE)/;

test("real Verus: every example in the pinned Verus source's examples that builds without Verus and verifies as a crate of its own passes the erasure check with no finding", { skip: realVerus, timeout: 4 * 3_600_000 }, async t => {
    await ownTargetDir(t, "verus-examples");
    const saved = process.env.PATH;
    process.env.PATH = `${dirname(process.env.PDD_VERUS_BIN!)}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    // The suite gives each run a tools folder of its own, so the checkout `pdd-kit tool verus source` made is read from
    // the user's, or from PDD_VERUS_SOURCE.
    const source = process.env.PDD_VERUS_SOURCE ?? join(toolsHome({}), `${verusToolSource.name}-source`, sourceFolder(verusToolSource));
    assert.ok(await sourceCheckout(verusToolSource).installed(source, AbortSignal.timeout(60_000)), `Verus's source at the pin isn't checked out in ${source}: run \`pdd-kit tool verus source\` first, or set PDD_VERUS_SOURCE to a checkout of it`);

    const root = await mkdtemp(join(tmpdir(), "pdd-kit-verus-examples-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    // The versions of Verus's macro crates the pinned vstd depends on, which the examples import by name.
    const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-verus-examples-new-"));
    await execFileAsync("cargo", ["verus", "new", "--lib", "probe"], { cwd: scratch });
    const manifest = await readFile(join(scratch, "probe", "Cargo.toml"), "utf8");
    const metadata = JSON.parse((await execFileAsync("cargo", ["metadata", "--format-version", "1"], { cwd: join(scratch, "probe"), maxBuffer: 1 << 26 })).stdout) as { packages: { name: string; version: string }[] };
    await rm(scratch, { recursive: true, force: true });
    const vstdLine = /^vstd = .*$/m.exec(manifest)![0];
    const macroCrates = ["verus_builtin", "verus_builtin_macros", "verus_state_machines_macros"].map(name => `${name} = "=${metadata.packages.find(entry => entry.name === name)!.version}"`);

    const examples: { name: string; file: string }[] = [];
    for (const folder of exampleFolders) {
        for (const file of (await readdir(join(source, "examples", folder))).filter(entry => entry.endsWith(".rs")).sort()) {
            const text = await readFile(join(source, "examples", folder, file), "utf8");
            const first = text.split("\n")[0]!.trim().split(" ");
            if (first[0] === "//" && first[1] === "rust_verify/tests/example.rs" && first[2] !== undefined && !verifies.has(first[2])) continue;
            const name = `ex_${`${folder}/${file}`.replace(/^\.\//, "").replace(/\.rs$/, "").replace(/[^A-Za-z0-9]/g, "_").toLowerCase()}`;
            const crate = join(root, name);
            await mkdir(join(crate, "src"), { recursive: true });
            await writeFile(join(crate, "src", /\bfn\s+main\s*\(/.test(text) ? "main.rs" : "lib.rs"), text);
            // A module file beside it, when the example declares it: cuckoo_hash_table's main.rs and its `mod cuckoo;`.
            for (const sibling of (await readdir(join(source, "examples", folder))).filter(entry => entry !== file && entry.endsWith(".rs"))) {
                if (new RegExp(`\\bmod\\s+${sibling.replace(/\.rs$/, "")}\\s*;`).test(text)) await cp(join(source, "examples", folder, sibling), join(crate, "src", sibling));
            }
            await writeFile(join(crate, "Cargo.toml"), `[package]\nname = "${name}"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\n${vstdLine}\n${macroCrates.join("\n")}\n\n[package.metadata.verus]\nverify = true\n\n[lints.rust]\nunexpected_cfgs = { level = "allow" }\n`);
            examples.push({ name, file: `${folder}/${file}`.replace(/^\.\//, "") });
        }
    }
    await writeFile(join(root, "Cargo.toml"), `[workspace]\nresolver = "2"\nmembers = [${examples.map(example => JSON.stringify(example.name)).join(", ")}]\n`);
    execFileSync("git", ["init", "-q", root]);

    const checked: string[] = [];
    const unbuildable: string[] = [];
    const unverified: string[] = [];
    const failures: string[] = [];
    for (const example of examples) {
        // An example written only for the verifier (Verus's attributes outside verus!, a ghost import with no cfg)
        // doesn't build without Verus: it ships nothing to compare.
        const built = await spawnCommand(["cargo", "check", "-q", "-p", example.name], { cwd: root });
        if (built.exit_code !== 0) {
            unbuildable.push(example.file);
            continue;
        }
        const account = await trustAccount(join(root, example.name), undefined, spawnCommand, verusRelease);
        if (!account.lines.some(line => line === "exit 0")) {
            unverified.push(example.file);
            continue;
        }
        checked.push(example.file);
        const found = account.lines.filter(line => finding.test(line));
        if (found.length) failures.push(`${example.file}\n  ${found.join("\n  ")}`);
    }
    t.diagnostic(`${checked.length} of ${examples.length} examples checked; ${unbuildable.length} don't build without Verus (${unbuildable.join(", ")}); ${unverified.length} don't verify as a crate of their own (${unverified.join(", ")})`);
    assert.deepEqual(failures, [], "an example that builds and verifies differs between what the build compiles and what the verifier checks");
    assert.ok(checked.length * 2 > examples.length, `only ${checked.length} of ${examples.length} examples were checked, so the corpus no longer says much`);
});
