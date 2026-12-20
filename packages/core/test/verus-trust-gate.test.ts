import { temporary, withVariables } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { basename, delimiter, dirname, join, relative } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { emittedVerusGateBody, joinEmitted } from "../scripts/verus-trust-gate.ts";
import { verusLog, verusRunOutput } from "./support/verus-run.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { verusProve } from "../src/backends/verus/index.ts";
import { verusRelease, verusRust } from "../src/backends/verus/release.ts";
import { verusTool, verusToolchain } from "../src/backends/verus/bundle.ts";
import { trustGateFile, trustGateScript, verusGateBody } from "../src/backends/trust-kit/file.ts";
import { spawnCommand, trustAccount, verusBundleName, type CommandResult } from "../src/backends/verus/account.ts";
import { platformOf } from "../src/backends/install.ts";
import { programFile, systemFolders, writeStandIn } from "./support/stand-in.ts";
import { zip } from "./support/zip.ts";
import { ownTargetDir } from "./support/cargo-target.ts";
import { verifierCurl } from "./support/offline-tools.ts";

const execFileAsync = promisify(execFile);
const here = `verus-${verusBundleName()}`;

const fixtures = fileURLToPath(new URL("./fixtures/verus-backend/", import.meta.url));
const repository = fileURLToPath(new URL("..", import.meta.url));
/** The trust gate a Verus-only project commits. */
const verusGate = () => trustGateScript(new Set(["verus"]));
/** Where a stand-in crate, the top folder of its project with no .git above it, commits its trust gate. */
const gatePath = (crate: string) => join(crate, ".github", "pdd-kit", trustGateFile);
/** Commits the Verus-only trust gate at `crate`'s gatePath. */
async function commitGate(crate: string): Promise<void> {
    await mkdir(dirname(gatePath(crate)), { recursive: true });
    await writeFile(gatePath(crate), await verusGate());
}

test("trust-gate-body.mjs is what TypeScript's compiler emits from the code `pdd-kit tool verus trust` runs, so the committed gate decides as the tool does (node scripts/verus-trust-gate.ts writes it again)", async () => {
    assert.equal(await readFile(verusGateBody, "utf8"), await emittedVerusGateBody());
});

test("the generator keeps each compiled module in a scope of its own, imports each Node module once as a namespace, and ends with the last module's result as verusGateModule", async () => {
    const emitted = (newline: string) => new Map([
        ["a.js", ["import { join } from \"node:path\";", "/** A. */", "export const a = join(\"x\");", ""].join(newline)],
        ["b.js", ["import { a } from \"./a.js\";", "import { dirname, join as joined } from \"node:path\";", "export function b() { return dirname(joined(a, \"y\")); }", ""].join(newline)],
    ]);
    const joined = [
        'import * as node_path from "node:path";', "",
        "// a.ts", "const module_backends_verus_a = (() => {", "const { join } = node_path;", "/** A. */", 'const a = join("x");', "return { a };", "})();", "",
        "// b.ts", "const module_backends_verus_b = (() => {", "const { a } = module_backends_verus_a;", "const { dirname, join: joined } = node_path;", 'function b() { return dirname(joined(a, "y")); }', "return { b };", "})();", "",
        "const verusGateModule = module_backends_verus_b;", "export { verusGateModule };", "",
    ].join("\n");
    assert.equal(joinEmitted(emitted("\n"), ["a", "b"]), joined);
    assert.equal(joinEmitted(emitted("\r\n"), ["a", "b"]), joined, "the same from CRLF");
    assert.equal(await run(`${joined}\nexport const result = verusGateModule.b();`), "x", "the joined module runs");
    assert.throws(() => joinEmitted(new Map([...emitted("\n"), ["c.js", "export const c = 1;\n"]]), ["a", "b"]), /emitted a\.js, b\.js, c\.js.*add c\.js to verusGateModules/);
    assert.throws(() => joinEmitted(new Map([...emitted("\n")].slice(0, 1)), ["a", "b"]), /b\.js wasn't emitted/);
});

/** The `result` export of the ES module `code`, run in this Node. */
async function run(code: string): Promise<unknown> {
    return (await import(`data:text/javascript,${encodeURIComponent(code)}`) as { result: unknown }).result;
}

test("the generator carries a module from outside the Verus folder, named by its path from that folder, as one of the gate's own", () => {
    const emitted = new Map([
        ["../../words.js", "export const quote = (text) => `'${text}'`;\n"],
        ["account.js", "import { quote } from \"../../words.js\";\nexport const line = quote(\"x\");\n"],
    ]);
    assert.match(joinEmitted(emitted, ["../../words", "account"]), /const module_words = \(\(\) => \{\nconst quote = \(text\) => `'\$\{text\}'`;\nreturn \{ quote \};[\s\S]*const \{ quote \} = module_words;/);
    assert.throws(() => joinEmitted(emitted, ["account"]), /add \.\.\/\.\.\/words\.js to verusGateModules/);
});

test("each module keeps its own names in the joined gate: a global another module shadows, a Node import renamed to a global's name and a name two modules declare change nothing elsewhere", async () => {
    const join = (words: string, account: string) => joinEmitted(new Map([["../../words.js", words], ["account.js", account]]), ["../../words", "account"]);
    assert.equal(await run(`${join("export const process = { env: { HOME: \"shadowed\" } };\nexport const own = process.env.HOME;\n", "export const result = process.env.HOME === undefined || process.env.HOME !== \"shadowed\";\n")}\nexport const result = verusGateModule.result;`), true, "a shadowed global");
    assert.deepEqual(await run(`${join("import { join as Array } from \"node:path\";\nexport const joined = Array(\"a\", \"b\");\n", "export const result = Array.of(7);\n")}\nexport const result = verusGateModule.result;`), [7], "a renamed Node import");
    assert.equal(await run(`${join("const label = \"words\";\nexport const first = label;\n", "import { first } from \"../../words.js\";\nconst label = \"account\";\nexport const result = `${first}/${label}`;\n")}\nexport const result = verusGateModule.result;`), "words/account", "a name two modules declare");
});

test("the generator refuses a name one scope of the joined gate declares twice, where a function body would keep the last one without a word", () => {
    const words = ["../../words.js", "export const quote = (text) => text;\n"] as const;
    const account = (text: string) => joinEmitted(new Map([words, ["account.js", text]]), ["../../words", "account"]);
    assert.throws(() => account("export function line() { return 1; }\nfunction line() { return 2; }\n"), /module_backends_verus_account's scope declares line twice/);
    assert.throws(() => account('import { quote } from "../../words.js";\nfunction quote() { return "mine"; }\nexport const line = quote("x");\n'), /module_backends_verus_account's scope declares quote twice/);
    // A var in a block belongs to the scope around the block; one in a function of its own doesn't.
    assert.throws(() => account("export function line() { return 1; }\nfor (const step of [1]) { if (step) { var line = step; } }\n"), /module_backends_verus_account's scope declares line twice/);
    assert.doesNotThrow(() => account("export function line() { var line = 2; return line; }\nexport const other = () => { var line = 3; return line; };\n"));
});

test("the generator refuses what it can't carry exactly: an import other than by name, a module listed after its importer, a name it doesn't export, a re-export, an export list, a default and a name of the gate's own", () => {
    const words = ["../../words.js", "export const quote = (text) => text;\n"] as const;
    const account = (text: string, modules = ["../../words", "account"]) => joinEmitted(new Map([words, ["account.js", text]]), modules);
    for (const line of ['import q from "../../words.js";', 'import * as q from "../../words.js";', 'import ts from "typescript";']) {
        assert.throws(() => account(`${line}\n`), /account\.js imports something trust-gate\.mjs can't carry/, line);
    }
    assert.throws(() => account('import { quote } from "../../words.js";\n', ["account", "../../words"]), /comes after it in verusGateModules/);
    assert.throws(() => account('import { other } from "../../words.js";\n'), /exports no other/);
    for (const [text, why] of [
        ['export { quote } from "../../words.js";\n', /exports by a list, a default or a re-export/],
        ["const a = 1;\nexport { a };\n", /exports by a list, a default or a re-export/],
        ["export default function f() {}\n", /exports a default/],
        ["const module_backends_verus_words = 1;\n", /names module_backends_verus_words, which is one of the gate's own names/],
    ] as const) assert.throws(() => account(text), why, text);
});

test("the generator binds a module's imports before its code, as an ES module does, and refuses what a function scope can't carry: an export that can change, a top-level await and two modules that would share a name", async () => {
    const words = ["../../words.js", "export const three = 3;\n"] as const;
    const join = (account: string, modules = ["../../words", "account"]) => joinEmitted(new Map([words, ["account.js", account]]), modules);
    assert.equal(await run(`${join('export const result = three;\nimport { three } from "../../words.js";\n')}\nexport const result = verusGateModule.result;`), 3, "a read before a later import");
    assert.throws(() => join("export let count = 0;\n"), /exports a binding it can change/);
    assert.throws(() => join("export function count() {}\nexport function bump() { count = 1; }\n"), /assigns count again/);
    assert.throws(() => join("export const ready = await Promise.resolve(1);\n"), /awaits at its top level/);
    assert.throws(() => joinEmitted(new Map([["a_b.js", "export const x = 1;\n"], ["a/b.js", "export const y = 2;\n"]]), ["a_b", "a/b"]), /would share the name module_backends_verus_a_b/);
});

test("the gate reads the last module's exports from its result, so no export of it hides a global from an earlier module, and every write to an export is refused, destructuring and loop targets included", async () => {
    const joined = joinEmitted(new Map([["../../words.js", "export const arch = process.arch;\n"], ["account.js", "export const process = 1;\nexport const result = process;\n"]]), ["../../words", "account"]);
    assert.equal(await run(`${joined}\nexport const result = [verusGateModule.result, module_words.arch === globalThis.process.arch];`).then(JSON.stringify), "[1,true]");
    const write = (text: string) => joinEmitted(new Map([["account.js", `export function count() {}\n${text}\n`]]), ["account"]);
    for (const text of ["[count] = [() => 1];", "({ count } = { count: () => 1 });", "({ a: count } = { a: () => 1 });", "[...count] = [];", "for (count of [() => 1]);", "for (count in { a: 1 });"]) {
        assert.throws(() => write(text), /assigns count again/, text);
    }
});

test("the trust gate a Verus-only project commits imports only Node's own modules, parses, carries only Verus's code, and names the Verus release it was written for", async t => {
    const script = await verusGate();
    const imports = [...script.matchAll(/^import .* from "([^"]+)";$/gm)].map(found => found[1]);
    assert.ok(imports.length > 0);
    assert.deepEqual(imports.filter(module => !module!.startsWith("node:")), []);
    assert.doesNotMatch(script, /\bimport\(/, "and loads nothing at run time");
    assert.ok(script.includes(`verusGate.checkTrust(rest, {"version":"${verusRelease.version}","sha256":${JSON.stringify(verusRelease.sha256)}});`), script.slice(-600));
    assert.doesNotMatch(script, /verusRustPin|rustupPin|verusSource/, "and carries no pin but the Verus release's");
    assert.match(script, /^\/\/ pdd-kit trust gate for: verus$/m);
    assert.doesNotMatch(script, /trustGateModule|kitGate/, "no LemmaScript, pulse-c or pulse-csharp code");
    const dir = temporary("pdd-kit-verus-gate-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    await writeFile(join(dir, trustGateFile), script);
    await execFileAsync(process.execPath, ["--check", join(dir, trustGateFile)]);
});

/**
 * A target of a stand-in crate: the log real Verus wrote that its `cargo verus verify` hands over, or none, as when Verus
 * stops before writing one; `quiet` when its run hands over the log and exits 0 but writes no results, `partial`
 * when its results are of part of the crate, as under a `--verify-*` flag, `lone` when a binary's run writes its
 * library's results alone, and `held` when its run leaves a process holding its standard output open for a while
 * after it exits; `discarded` when its run, except in a renamed copy, prints a line that isn't Verus's, writes no log and
 * fails: `printer` as when Verus's VIR printer stops on increment::café (sise's `invalid atom` panic), `quoted` when
 * a diagnostic only quotes that panic's words, `other` for any other failure. A library's `crateTypes` are its `[lib] crate-type`, `lib` when not given.
 */
type FakeTarget = { kind: "lib" | "bin"; name: string; log?: string; src?: string; quiet?: boolean; partial?: boolean; lone?: boolean; held?: boolean; discarded?: "printer" | "quoted" | "other"; crateTypes?: string[] };
/** A package as `cargo metadata` lists it; `metadata` is its [package.metadata] table, null when it has none. */
type FakePackage = { name: string; targets: FakeTarget[]; metadata?: unknown };

const vir = (name: string) => join(fixtures, "vir", name);

/**
 * A project whose verified crate builds with a stand-in `cargo`: `cargo metadata` lists `packages`, and `cargo verus
 * verify … -p <package> --lib|--bin <name> -- --log vir --log-dir <dir>` copies that target's log into the folder, or,
 * for a target with none, fails without writing one; `cargo config get` sets nothing. A build's expansion and the verifier's (`-Zunpretty=expanded`) are
 * both src/lib.rs as it is, the verifier's printed twice as Verus prints its passes, so they never differ, but that a
 * binary's verifier passes also hold verifier-extra.rs when the crate has one; `cargo clean` does nothing. `verus --version` names `verusVersion`, and
 * there is no `verus` on PATH when it is null. Each call a stand-in gets is recorded, and `leak <program>` beside it when the
 * call's environment holds PDD_KIT_CALLER_ONLY, a variable only the caller sets. `list` gives the stand-in `cargo` other
 * packages from its next call on, for a crate whose first package keeps its name.
 */
async function fakeProject(t: TestContext, packages: readonly FakePackage[], verusVersion: string | null = verusRelease.version): Promise<{ crate: string; env: Record<string, string>; calls: () => Promise<string[]>; list: (packages: readonly FakePackage[]) => Promise<void> }> {
    // The real path, as the account names the crate and the verus on PATH: on macOS the temporary folder is behind a link.
    const root = await realpath(temporary("pdd-kit-verus-gate-crate-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const crate = join(root, "verified", "verus");
    await mkdir(join(crate, "src"), { recursive: true });
    await writeFile(join(crate, "Cargo.toml"), `[package]\nname = "${packages[0]!.name}"\nversion = "0.1.0"\n`);
    await writeFile(join(crate, "src", "lib.rs"), "pub fn increment(x: u64) -> u64 { x + 1 }\n");
    // The stand-ins are a Verus release's, where PDD Kit installs one, and trusted as such; the toolchain's rust-src is in a
    // rustup home's toolchain. The temporary folder of the account is a folder of its own beside them.
    const bin = join(root, "tools", "verus", "fake", "bin");
    await mkdir(bin, { recursive: true });
    await mkdir(join(root, "tmp"));
    const calls = join(root, "calls.log");
    await writeFile(join(root, "packages.json"), JSON.stringify(packages));
    await writeFile(join(bin, "cargo.cjs"), [
        "const { appendFileSync, copyFileSync, readFileSync } = require('node:fs');",
        "const args = process.argv.slice(2);",
        `appendFileSync(${JSON.stringify(calls)}, \`cargo \${args.join(' ')}\\n\${process.env.PDD_KIT_CALLER_ONLY ? 'leak cargo\\n' : ''}\`);`,
        `const packages = JSON.parse(readFileSync(${JSON.stringify(join(root, "packages.json"))}, 'utf8'));`,
        // A build script of the crate's, which runs as the user, that lets others write in the account's target folder.
        "if (args[0] === 'verus' && args.includes('--target-dir') && require('node:fs').existsSync(require('node:path').join(process.cwd(), 'loosen-target'))) require('node:fs').chmodSync(args[args.indexOf('--target-dir') + 1], 0o777);",
        "if (args[0] === 'metadata') console.log(JSON.stringify({ packages: packages.map(p => ({ id: 'path+file:///x#' + p.name + '@0.1.0', name: p.name, ...'metadata' in p ? { metadata: p.metadata } : {}, targets: p.targets.map(t => ({ kind: t.crateTypes ?? [t.kind], name: t.name, ...t.src ? { src_path: require('node:path').join(process.cwd(), t.src) } : {} })) })) }));",
        "else if (args[0] === 'clean') {}",
        "else if (args[0] === 'config') console.log(args.includes('json') ? '{}' : '');",
        "else if (args.includes('-Zunpretty=expanded')) {",
        "  const extra = require('node:path').join(process.cwd(), 'verifier-extra.rs');",
        "  const pass = '#![feature(prelude_import)]\\n' + readFileSync(require('node:path').join(process.cwd(), 'src', 'lib.rs'), 'utf8') + (args[0] === 'verus' && args.includes('--bin') && require('node:fs').existsSync(extra) ? readFileSync(extra, 'utf8') : '');",
        "  console.log(pass.repeat(args[0] === 'verus' ? 2 : 1));",
        "}",
        // A refuted test's run answers as refutes.json beside the crate says for its name, when it says: what it prints, the
        // VIR log it writes, and its exit status, or a signal.
        "else if (args[0] === 'verus' && args.includes('--cfg') && require('node:fs').existsSync(require('node:path').join(process.cwd(), 'refutes.json'))) {",
        "  const answer = JSON.parse(readFileSync(require('node:path').join(process.cwd(), 'refutes.json'), 'utf8'))[/pdd_refute=\"(.*)\"/.exec(args[args.indexOf('--cfg') + 1])[1]];",
        "  if (answer.vir !== undefined && args.includes('--log-dir')) require('node:fs').writeFileSync(require('node:path').join(args[args.indexOf('--log-dir') + 1], 'crate.vir'), answer.vir);",
        "  process.stdout.write(answer.out);",
        "  if (answer.signal) process.kill(process.pid, 'SIGKILL');",
        "  process.exit(answer.exit);",
        "}",
        "else if (args[0] === 'verus' && args.includes('--log-dir')) {",
        "  const name = args[args.indexOf('-p') + 1];",
        "  const lib = args.includes('--lib');",
        "  const target = packages.find(p => p.name === name)?.targets.find(t => lib ? t.kind === 'lib' : t.kind === 'bin' && t.name === args[args.indexOf('--bin') + 1]);",
        // A renamed copy's run is in a target folder of its own, whose name ends -ascii.
        "  if (target?.discarded && !args[args.indexOf('--target-dir') + 1].endsWith('-ascii')) { console.log('not a document'); if (target.discarded !== 'other') console.error((target.discarded === 'printer' ? \"thread 'rustc' (7) panicked at /home/runner/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/sise-0.8.0/src/serializer.rs:146:9:\\n\" : 'error: a diagnostic that quotes it\\n') + 'invalid atom \"increment::caf\\u00e9\"'); process.exit(101); }",
        // A target with no log is one rustc refused, after Verus verified vstd, as it does first in a fresh target folder.
        "  if (!target?.log) { console.error('verification results:: 2357 verified, 0 errors'); console.error(`error: could not compile \\`${name}\\``); process.exit(101); }",
        "  copyFileSync(target.log, require('node:path').join(args[args.indexOf('--log-dir') + 1], 'crate.vir'));",
        // The root package's results: each crate's JSON document on standard output, as `--output-json` writes it, else
        // Verus's plain line. A binary's run builds the package's library too when it links it, which writes its own document.
        "  if (target.held) require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 3000)'], { stdio: ['ignore', 'inherit', 'ignore'], detached: true }).unref();",
        "  if (target.quiet) {}",
        "  else if (args.includes('--output-json')) for (const last of !lib && !target.lone && packages.find(p => p.name === name).targets.some(t => t.kind === 'lib' && (t.crateTypes ?? ['lib']).some(k => ['lib', 'rlib', 'dylib', 'proc-macro'].includes(k))) ? [false, true] : [true]) console.log(JSON.stringify({ 'func-details': {}, 'verification-results': { 'encountered-error': false, 'encountered-vir-error': false, ...last && target.partial ? {} : { success: true }, verified: 1, errors: 0, 'is-verifying-entire-crate': !(last && target.partial) } }, null, 2));",
        "  else console.error('verification results:: 1 verified, 0 errors');",
        "} else if (args[0] === 'verus') console.error('verification results:: 1 verified, 0 errors');",
    ].join("\n"));
    writeStandIn(join(bin, "cargo"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(bin, "cargo.cjs"))} "$@"\n`);
    if (verusVersion !== null) {
        writeStandIn(join(bin, "verus"), `#!/bin/sh\necho "verus $*" >> ${JSON.stringify(calls)}\n[ -z "$PDD_KIT_CALLER_ONLY" ] || echo "leak verus" >> ${JSON.stringify(calls)}\nprintf 'Verus\\n  Version: %s\\n  Profile: release\\n  Toolchain: 1.100.0-x86_64-unknown-linux-gnu\\n' ${JSON.stringify(verusVersion)}\n`);
        // The release's Z3 beside it, as a bundle has one.
        writeStandIn(join(bin, "z3"), "#!/bin/sh\n");
    }
    // The toolchain's rust-src, as much of it as the account reads: a lang item's trait and an auto trait.
    const sysroot = join(root, "rustup", "toolchains", "fake");
    const library = join(sysroot, "lib", "rustlib", "src", "rust", "library");
    for (const [crate, text] of [
        ["core", "#[lang = \"drop\"]\npub trait Drop {\n    fn drop(&mut self);\n}\n\npub unsafe auto trait Send {}\n"],
        ["alloc", "pub struct Vec;\n"],
        ["std", "#[lang = \"termination\"]\npub trait Termination {}\n"],
    ] as const) {
        await mkdir(join(library, crate, "src"), { recursive: true });
        await writeFile(join(library, crate, "src", "lib.rs"), text);
    }
    writeStandIn(join(bin, "rustc"), `#!/bin/sh\necho "rustc $*" >> ${JSON.stringify(calls)}\n[ -z "$PDD_KIT_CALLER_ONLY" ] || echo "leak rustc" >> ${JSON.stringify(calls)}\necho ${JSON.stringify(sysroot)}\n`);
    // The stand-ins name their files themselves: the account runs every command in an environment of its own. The Z3 is
    // the one beside this verus, as the account requires, never one an earlier real-Verus test named in this process.
    // The account's temporary folder is TMPDIR's, or on Windows TEMP's.
    const accountTemporary = join(root, "tmp");
    const env = { PATH: [bin, dirname(process.execPath), ...systemFolders()].join(delimiter), PDD_KIT_TOOLS_HOME: join(root, "tools"), RUSTUP_HOME: join(root, "rustup"), TMPDIR: accountTemporary, ...process.platform === "win32" ? { TEMP: accountTemporary, TMP: accountTemporary } : {}, VERUS_Z3_PATH: verusVersion === null ? "" : join(bin, programFile("z3")) };
    const list = async (next: readonly FakePackage[]) => {
        assert.equal(next[0]!.name, packages[0]!.name, "the crate's first package keeps the name its Cargo.toml gives it");
        await writeFile(join(root, "packages.json"), JSON.stringify(next));
    };
    return { crate, env, calls: async () => (await readFile(calls, "utf8").catch(() => "")).split("\n").filter(Boolean), list };
}

/** What `pdd-kit tool <backend> <tool> …` prints and the code it exits with, with the variables in `env` set while it runs. */
async function tool(env: Record<string, string>, name: string, args: string[], timeoutMs = 120_000): Promise<{ code: number; out: string }> {
    return withVariables(env, async () => {
        const out: string[] = [];
        const code = await runTool("verus", name, args, { out: text => out.push(text), err: text => out.push(text) }, AbortSignal.timeout(timeoutMs));
        return { code, out: out.join("") };
    });
}

/**
 * What `pdd-kit tool verus trust --crate <crate> --expect <list>` prints. It exits 0 exactly when the account matches the
 * list, and otherwise 125 when `refused`, cargo refusing the crate before Verus verified anything, or else 1.
 */
async function toolAccount(crate: string, list: string, env: Record<string, string>, { timeoutMs = 120_000, refused = false } = {}): Promise<string> {
    const run = await tool(env, "trust", ["--crate", crate, "--expect", list], timeoutMs);
    assert.equal(run.code, /^trust account: (justified|matches )/.test(verdict(run.out) ?? "") ? 0 : refused ? 125 : 1, `the tool exits 0 exactly when the account matches the list, and 125 when no contract was checked: ${run.out}`);
    return run.out;
}

/** What the committed trust-gate.mjs verus (`cwd`'s own, unless `path` names another) prints, with the code it exits with, run with Node in `cwd` as the CI step runs it. */
async function script(cwd: string, args: string[], env: Record<string, string>, timeoutMs = 120_000, path = gatePath(cwd)): Promise<{ code: number; out: string; err: string }> {
    return await execFileAsync(process.execPath, [path, "verus", ...args], { cwd, env: { ...process.env, ...env }, timeout: timeoutMs, maxBuffer: 1 << 26 })
        .then(result => ({ code: 0, out: result.stdout, err: result.stderr }), (error: { code: number; stdout: string; stderr: string }) => ({ code: error.code, out: error.stdout, err: error.stderr }));
}
const scriptAccount = async (crate: string, list: string, env: Record<string, string>, timeoutMs = 120_000) => {
    const run = await script(crate, ["--expect", list], env, timeoutMs);
    return { code: run.code, out: `${run.out}${run.err}` };
};

/** The log folder each run makes for itself is the only thing two runs print differently. */
const sameRun = (text: string) => text.replace(/pdd-kit-verus-vir-[A-Za-z0-9]{6}/g, "pdd-kit-verus-vir-<run>").trimEnd();
const verdict = (text: string) => text.trimEnd().split("\n").at(-1);
/** The last line of an account that isn't justified, which counts its problems. */
const notJustified = /^trust account: \d+ problem\(s\): read the lines above$/;

test("differential, on logs Verus wrote: the committed gate prints exactly what `pdd-kit tool verus trust --expect` prints, and exits 0 only when the tool's last line says the account matches", async t => {
    const lemmas = "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n";
    const items = ["assume_specification core::time::impl&%0::as_secs", "external increment::ExtStruct", "external increment::OutsideStruct", "external increment::ext_inside", "external increment::impl&%1::m", "external increment::outside_plain", "external_body increment::Hidden", "external_body increment::impl&%0::trusted"].join("\n");
    const partial = join(temporary("pdd-kit-partial-"), "partial.vir");
    t.after(() => rm(dirname(partial), { recursive: true, force: true }));
    await writeFile(partial, (await readFile(vir("lemmas-and-io.vir"), "utf8")).replace(/\(arch_word_bits[^\n]*\n?$/, ""));
    // The second crate of a workspace: the items log, as the crate `items` it is audited as would have it.
    const itemsCrate = join(dirname(partial), "items-crate.vir");
    await writeFile(itemsCrate, (await readFile(vir("items.vir"), "utf8")).replaceAll("increment::", "items::"));
    // A binary target is a crate of its own, named after it, and its account is of its own items.
    const toolCrate = join(dirname(partial), "tool-crate.vir");
    await writeFile(toolCrate, (await readFile(vir("macro-assume.vir"), "utf8")).replaceAll("increment::", "tool::"));
    const lib = (log?: string): FakePackage[] => [{ name: "increment", targets: [{ kind: "lib", name: "increment", ...log === undefined ? {} : { log } }] }];
    // On Windows each case's two accounts take about five seconds, their folders' access lists read through PowerShell,
    // so all twelve come near the test's two minutes on a slow runner. What the cases check doesn't depend on the
    // system, and other systems run them all; on Windows the six marked `windows` run, one of each outcome: a list that
    // matches, one that differs, a log that can't be read, a list that can't be read, a binary target and a refused crate.
    const cases: { name: string; windows?: true; packages: FakePackage[]; list: string | undefined; matches: boolean; refused?: true; shows?: RegExp }[] = [
        { name: "both trusted pieces listed", windows: true, packages: lib(vir("lemmas-and-io.vir")), list: `# the plan's trusted pieces\n${lemmas.replace("external_body increment::io::read_input", "external_body   increment::io::read_input")}\n`, matches: true },
        { name: "a trusted piece the list misses", windows: true, packages: lib(vir("lemmas-and-io.vir")), list: "external_body increment::io::read_input\n", matches: false, shows: /NOT LISTED external_body increment::io::lemmas::read_input/ },
        { name: "a listed piece Verus doesn't trust", packages: lib(vir("lemmas-and-io.vir")), list: `${lemmas}external_body increment::io::write_output\n`, matches: false, shows: /LISTED BUT NOT FOUND external_body increment::io::write_output/ },
        { name: "an admit a macro wrote, even when listed", packages: lib(vir("macro-assume.vir")), list: "external_body increment::io::read_input\nassume increment::increment_spec::increment\n", matches: false, shows: /NOT LISTED assume increment::increment_spec::increment .* an assumption is never a trusted piece/ },
        { name: "assume_specification, external and external_body items, all listed", packages: lib(vir("items.vir")), list: items, matches: true },
        { name: "an assume_specification the list misses", packages: lib(vir("items.vir")), list: items.replace("assume_specification core::time::impl&%0::as_secs\n", ""), matches: false, shows: /NOT LISTED assume_specification core::time::impl&%0::as_secs/ },
        { name: "a partial log", windows: true, packages: lib(partial), list: "external_body increment::io::read_input\n", matches: false, shows: /The VIR log can't be read: the log doesn't end with the arch_word_bits item[\s\S]*the trust account is incomplete/ },
        { name: "a list that can't be read", windows: true, packages: lib(vir("lemmas-and-io.vir")), list: undefined, matches: false, shows: /trusted\.txt can't be read, so nothing was compared/ },
        // Every piece listed is no match while a target's run shows no results of Verus's own: the target is unproved.
        { name: "a target whose run writes its log and exits 0 with no results, every piece listed", packages: [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir"), quiet: true }] }], list: lemmas, matches: false, shows: /^UNPROVEN {3}increment --lib {2}verified increment --lib: /m },
        { name: "a binary target whose admit the list doesn't name", windows: true, packages: [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }, { kind: "bin", name: "tool", log: toolCrate }] }], list: lemmas, matches: false, shows: /-p increment --bin tool[\s\S]*NOT LISTED assume tool::increment_spec::increment/ },
        { name: "a workspace of two packages, every piece listed", packages: [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }, { name: "items", targets: [{ kind: "lib", name: "items", log: itemsCrate }] }], list: `${lemmas}${items.replaceAll("increment::", "items::")}\n`, matches: true, shows: /-p items --lib/ },
        { name: "Verus stopping before it writes the log", windows: true, packages: lib(undefined), list: lemmas, matches: false, refused: true, shows: /Verus wrote no VIR log, so nothing was read[\s\S]*could not compile `increment`[\s\S]*the trust account is incomplete/ },
    ];
    // One project for every case, each giving the stand-in its packages and the project its list: the account's folders,
    // made and checked the first time, are there for the rest (on Windows making each costs icacls and PowerShell).
    const { crate, env, list: packages } = await fakeProject(t, cases[0]!.packages);
    await commitGate(crate);
    const project = dirname(dirname(crate));
    const list = join(crate, "trusted.txt");
    // What the project's folder holds: each folder, and each file by a digest of its bytes, by its path in the folder.
    const holds = async () => Object.fromEntries(await Promise.all((await readdir(project, { recursive: true, withFileTypes: true })).map(async found => {
        const path = join(found.parentPath, found.name);
        return [relative(project, path), found.isDirectory() ? "folder" : createHash("sha256").update(await readFile(path)).digest("hex")] as const;
    })));
    /** What the project held after the first case, which every later case starts from and leaves as it found it. */
    let start: Record<string, string> | undefined;
    for (const entry of process.platform === "win32" ? cases.filter(entry => entry.windows) : cases) {
        await packages(entry.packages);
        if (entry.list === undefined) await rm(list, { force: true });
        else await writeFile(list, entry.list);
        const toolOut = await toolAccount(crate, list, env, { refused: entry.refused });
        const scriptRun = await scriptAccount(crate, list, env);
        assert.equal(sameRun(scriptRun.out), sameRun(toolOut), entry.name);
        assert.equal(verdict(toolOut), entry.matches ? `trust account: matches ${list}` : `trust account: DIFFERS from ${list}`, entry.name);
        assert.equal(scriptRun.code, entry.matches ? 0 : 1, `${entry.name}: the script's exit code is its verdict`);
        if (entry.shows) assert.match(toolOut, entry.shows, entry.name);
        // The case takes back what it wrote, its list, its packages and the stand-ins' record of its calls, so no case
        // sees another's: the project holds what the first case left, its files and the account's own folders.
        await rm(list, { force: true });
        await packages(cases[0]!.packages);
        await rm(join(project, "calls.log"), { force: true });
        const now = await holds();
        start ??= now;
        assert.deepEqual(now, start, `${entry.name}: the project holds what it held after the first case`);
    }
});

test("every command the account runs, from the tool and from the committed script, gets the environment accountRunner makes, never the caller's: no account code spawns a process any other way", async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    await commitGate(crate);
    const caller = { ...env, PDD_KIT_CALLER_ONLY: "1" };
    await tool(caller, "trust", ["--crate", crate]);
    await script(crate, [], caller);
    const seen = await calls();
    assert.ok(["cargo metadata", "cargo config get", "cargo verus verify", "verus --version", "rustc --print sysroot"].every(command => seen.some(line => line.startsWith(command))), seen.join("\n"));
    assert.deepEqual(seen.filter(line => line.startsWith("leak")), [], seen.join("\n"));
    // The only processes the account's modules start are boundedRun's, the system's own tools by their absolute paths
    // with the environment it is given (Windows' own folders for windowsTool's, LC_ALL=C alone for macOS's ls), and
    // spawnCommand's; nothing calls spawnCommand but through accountRunner, which trustAccount and checkTrust hand it to.
    const sources = await Promise.all(["ascii", "ascii-rules", "vir-rules", "vir", "trust", "rusttext", "rust-text-rules", "derives", "justify", "expand", "account"].map(name => readFile(join(import.meta.dirname, "..", "src", "backends", "verus", `${name}.ts`), "utf8")));
    const code = sources.join("\n");
    assert.deepEqual(code.match(/(?<![.\w])(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork|runProcess)\(/g), ["spawnSync(", "spawn("]);
    const windowsTool = /^function windowsTool\([\s\S]*?\n\}$/m.exec(code)?.[0] ?? "";
    assert.match(windowsTool, /const found = windowsToolPath\(name, process\.env, outside, realPath, loadedSystemFolder\(\)\);/, "windowsTool starts only the program windowsToolPath finds");
    assert.match(windowsTool, /return boundedRun\(found\.program, args, \{ \.\.\.Object\.fromEntries\(own\), LC_ALL: "C", \.\.\.env \}, systemToolTimeoutMs\);/, "windowsTool's environment is Windows' own folders and what it is given");
    const boundedRun = /^export function boundedRun\([\s\S]*?\n\}$/m.exec(code)?.[0] ?? "";
    assert.match(boundedRun, /const ran = spawnSync\(program, \[\.\.\.args\], \{ encoding: "utf8", windowsHide: true, env, timeout: timeoutMs, killSignal: "SIGKILL" \}\);/, "the one spawnSync, bounded in time, with the environment it is given alone");
    assert.deepEqual(code.match(/\bboundedRun\(\S+/g), ["boundedRun(program:", "boundedRun(\"/bin/ls\",", "boundedRun(found.program,"], "boundedRun runs macOS's /bin/ls and windowsTool's program alone");
    assert.doesNotMatch(windowsTool, /\.\.\.process\.env/, "never the caller's whole environment");
    const runner = /^export const spawnCommand: RunCommand = \(argv, options\) => new Promise\(done => \{\n[\s\S]*?\n\}\);$/m.exec(code)?.[0] ?? "";
    assert.match(runner, /\n {2}const child = spawn\(/, "the one spawn is spawnCommand's");
    assert.deepEqual(code.match(/\bspawnCommand\b.{0,1}/g), ["spawnCommand:", "spawnCommand,", "spawnCommand,"]);
    assert.deepEqual(code.match(/\bspawner\(/g), ["spawner("], "accountRunner calls what it is handed once, with its environment");
});

test("a build of the crate that lets others write in the account's target folder stops the account before it cleans there again: each cleanup checks the folder first", { skip: process.platform === "win32" ? "modes are POSIX's" : false }, async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    await writeFile(join(crate, "loosen-target"), "");
    const run = await tool(env, "trust", ["--crate", crate]);
    assert.match(run.out, /ACCOUNT TARGET: .* has mode 777, not 700, so others can reach it/, run.out);
    const seen = await calls();
    const verified = seen.findIndex(line => line.startsWith("cargo verus verify"));
    assert.ok(verified >= 0, seen.join("\n"));
    assert.deepEqual(seen.slice(verified).filter(line => line.startsWith("cargo clean")), [], "nothing is cleaned once the folder isn't the user's alone");
});

test("the committed script takes --expect and --crate as two words or as --name=value; with each form it compares, so an admit the list doesn't name fails it", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("macro-assume.vir") }] }]);
    await commitGate(crate);
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::read_input\n");
    const elsewhere = dirname(crate);
    for (const [cwd, args] of [
        [crate, ["--expect", "trusted.txt"]],
        [crate, ["--expect=trusted.txt"]],
        [elsewhere, ["--crate", crate, "--expect", join(crate, "trusted.txt")]],
        [elsewhere, [`--crate=${crate}`, `--expect=${join(crate, "trusted.txt")}`]],
    ] as const) {
        const run = await execFileAsync(process.execPath, [gatePath(crate), "verus", ...args], { cwd, env: { ...process.env, ...env } }).then(() => ({ code: 0, out: "" }), (error: { code: number; stdout: string }) => ({ code: error.code, out: error.stdout }));
        assert.equal(run.code, 1, args.join(" "));
        assert.match(run.out, /NOT LISTED assume increment::increment_spec::increment[\s\S]*trust account: DIFFERS from /, args.join(" "));
        assert.ok(run.out.includes(`(in ${crate})`), `${args.join(" ")}: the crate it was given`);
    }
});

test("the committed script stops with exit 2, running nothing, on a mistake in its arguments: an option without a value, an unknown option, a positional argument, or an option given twice", async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("macro-assume.vir") }] }]);
    await commitGate(crate);
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::read_input\n");
    for (const [args, says] of [
        [["--expect"], /--expect needs a value/],
        [["--expect="], /--expect needs a value/],
        [["--expect", "--crate", "."], /--expect needs a value/],
        [["--crate"], /--crate needs a value/],
        [["--expected", "trusted.txt"], /--expected isn't an option of trust-gate\.mjs verus/],
        [["--expected=trusted.txt"], /--expected isn't an option of trust-gate\.mjs verus/],
        [["-e", "trusted.txt"], /-e isn't an option of trust-gate\.mjs verus/],
        [["trusted.txt"], /takes no argument "trusted\.txt"/],
        [["--expect", "trusted.txt", "extra"], /takes no argument "extra"/],
        [["--expect", "trusted.txt", "--expect", "other.txt"], /--expect is given twice/],
        [["--crate", join(crate, "missing"), "--expect", "trusted.txt"], new RegExp(`--crate ${join(crate, "missing").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} isn't a folder`)],
    ] as const) {
        const run = await script(crate, [...args], env);
        assert.equal(run.code, 2, `${args.join(" ")}: ${run.out}${run.err}`);
        assert.match(run.err, says, args.join(" "));
        assert.match(run.err, /usage: node \.github\/pdd-kit\/trust-gate\.mjs verus \[--crate <dir>\] \[--files <file,\.\.\.>\] \[--expect <trusted\.txt>\]/);
        assert.match(run.err, /^trust-gate\.mjs verus: [^\n]*\.\n/, `${args.join(" ")}: said as a sentence, as the other backends say theirs`);
        assert.equal(run.out, "", `${args.join(" ")}: it prints no account`);
    }
    assert.deepEqual(await calls(), [], "neither Verus nor cargo ran");
});

test("the committed script compares nothing and exits 1, naming the fix, when the Verus on PATH isn't the release it was written for", async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }], "0.2099.01.01.0000000");
    await commitGate(crate);
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n");
    const run = await script(crate, ["--expect", "trusted.txt"], env);
    assert.equal(run.code, 1, `${run.out}${run.err}`);
    assert.match(run.err, new RegExp(`reads the VIR log of Verus ${verusRelease.version.replaceAll(".", "\\.")}, and the Verus on PATH, \\S+[\\\\/]verus(?:\\.exe)?, is 0\\.2099\\.01\\.01\\.0000000, so`));
    assert.match(run.err, /so it compared nothing\. Install Verus \S+ in pdd-kit's tools folder, outside the checkout, with the command below, which checks the release's SHA-256 before it unpacks anything, and take the Verus of another release off PATH: the check finds the tools folder's itself when PATH has no verus\. Or write trust-gate\.mjs again with `pdd-kit tool verus trust-gate`/);
    assert.ok(run.err.endsWith("To install:\n  pdd-kit tool verus install\n"), run.err);
    assert.doesNotMatch(run.out, /trust account:/);
    assert.deepEqual((await calls()).filter(call => call.startsWith("cargo")), [], "cargo didn't run");
});

/** The command the account names to install Verus in pdd-kit's tools folder, and the folder to put on PATH, as a pattern. */
const installFix = (text: string) => text.includes([
    `nstall Verus ${verusRelease.version} in pdd-kit's tools folder, outside the checkout, with the command below, which checks the release's SHA-256 before it unpacks anything; the account finds it there itself. Then run this again:\n`,
    "  pdd-kit tool verus install\n",
].join(""));

/** A Verus release bundle of the pinned commit in `folder`, whose verus logs each call to `calls` and names `version`; the names of its files. */
async function bundleIn(folder: string, calls: string, version = verusRelease.version): Promise<string[]> {
    await mkdir(folder, { recursive: true });
    const programs = [...writeStandIn(join(folder, "verus"), `#!/bin/sh\necho "verus $*" >> ${JSON.stringify(calls)}\nprintf 'Verus\\n  Version: %s\\n  Profile: release\\n  Toolchain: 1.100.0-x86_64-unknown-linux-gnu\\n' ${JSON.stringify(version)}\n`), ...writeStandIn(join(folder, "z3"), "#!/bin/sh\n")];
    await writeFile(join(folder, "version.json"), JSON.stringify({ verus: { version, commit: verusRelease.commit } }));
    return [...programs.map(program => basename(program)), "version.json"];
}

test("a verus only in the project, as its .verus holds one, is never run: the committed script and the tool say where it is, why, and the command that installs Verus in pdd-kit's tools folder; with no verus at all, that there is none", async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }], null);
    await commitGate(crate);
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n");
    const none = await script(crate, ["--expect", "trusted.txt"], env);
    assert.equal(none.code, 1, `${none.out}${none.err}`);
    assert.match(none.err, /, and there is no verus on PATH, so it compared nothing\. Install Verus /);
    assert.ok(installFix(none.err), none.err);
    const project = join(crate, ".verus", here);
    await bundleIn(project, join(dirname(crate), "calls.log"));
    const inProject = { ...env, PATH: `${project}${delimiter}${env.PATH}` };
    const refused = await script(crate, ["--expect", "trusted.txt"], inProject);
    assert.equal(refused.code, 1, `${refused.out}${refused.err}`);
    assert.ok(refused.err.includes(`, and the verus on PATH, ${join(project, programFile("verus"))}, is in a folder of the project or the temporary folder, where the account never runs a program, so it compared nothing. `), refused.err);
    assert.ok(installFix(refused.err), refused.err);
    assert.ok(refused.err.includes(`so it compared nothing. Take ${project} off PATH, and install Verus `), "the project's copy leaves PATH");
    assert.doesNotMatch(refused.out, /trust account:/);
    assert.deepEqual((await calls()).filter(call => call.startsWith("verus") || call.startsWith("cargo")), [], "neither the project's verus nor cargo ran");
});

test("verus trust stops on a failed download, never runs the project's .verus, and reuses an installed release offline", async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }], null);
    // The folder fakeProject made, which removes it after the test: crate is <root>/verified/verus.
    const root = dirname(dirname(crate));
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n");
    const project = join(crate, ".verus", here);
    await bundleIn(project, join(root, "project-calls.log"));
    const inProject = { ...env, PATH: `${project}${delimiter}${env.PATH}` };
    const fresh = { ...env, ATOMIC_OFFLINE: "0", HOME: root, USERPROFILE: root, NODE_OPTIONS: verifierCurl, PATH: [project, env.PATH!.split(delimiter)[0]!].join(delimiter) };
    const refused = await tool(fresh, "trust", ["--crate", crate, "--expect", join(crate, "trusted.txt")]);
    assert.equal(refused.code, 1, refused.out);
    assert.match(refused.out, /^verus trust couldn't run: verus .*curl couldn't download https:\/\/github\.com\/githubnext\/pdd-kit\/releases\/download\/tools-[\d.]+\/verus-\S+\.zip \(exit 7\)/);
    assert.deepEqual(await calls(), []);
    assert.doesNotMatch(refused.out, /cargo search|no such command/);
    assert.equal(await readFile(join(env.PDD_KIT_TOOLS_HOME!, "verus", verusRelease.version, ".verus", here, "verus"), "utf8").catch(() => undefined), undefined, "nothing installed");
    // The release installed in the tools folder, as a checked install leaves it: the account runs it, never the project's.
    await bundleIn(join(env.PDD_KIT_TOOLS_HOME!, "verus", verusRelease.version, ".verus", here), join(dirname(crate), "calls.log"));
    const run = await tool({ ...inProject, ATOMIC_OFFLINE: "1" }, "trust", ["--crate", crate, "--expect", join(crate, "trusted.txt")]);
    if (process.platform === "win32") {
        // On Windows cmd, PowerShell, Node and Rust each pick a verus differently, so every one PATH names is held to
        // the trust rule: the project's fails the account for as long as it stays on PATH.
        assert.ok(run.out.includes(`BUILD ENV PATH: verus is ${join(project, programFile("verus"))}, in a folder of the project or the temporary folder`), run.out);
        assert.equal(verdict(run.out), `trust account: DIFFERS from ${join(crate, "trusted.txt")}`, run.out);
    } else assert.equal(verdict(run.out), `trust account: matches ${join(crate, "trusted.txt")}`, run.out);
    assert.ok((await calls()).some(call => call.startsWith("cargo verus verify")), "the account ran Verus");
    assert.equal(await readFile(join(root, "project-calls.log"), "utf8").catch(() => ""), "", "the project's verus never ran");
});

test("the pinned release already in the tools folder goes first on PATH for pdd-kit tool verus trust, ahead of another release a trusted folder on PATH holds, and nothing is installed", async t => {
    // A trusted folder on PATH holds Verus of another release; the pinned one is already in pdd-kit's tools folder.
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }], "0.2026.01.01.0000000");
    const pinnedCalls = join(dirname(crate), "pinned-calls.log");
    await bundleIn(join(env.PDD_KIT_TOOLS_HOME!, "verus", verusRelease.version, ".verus", here), pinnedCalls);
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n");
    const run = await tool({ ...env, VERUS_Z3_PATH: "" }, "trust", ["--crate", crate, "--expect", join(crate, "trusted.txt")]);
    assert.equal(verdict(run.out), `trust account: matches ${join(crate, "trusted.txt")}`, run.out);
    assert.equal(run.code, 0, run.out);
    assert.doesNotMatch(run.out, /installed Verus/, "nothing is installed");
    assert.ok((await readFile(pinnedCalls, "utf8")).includes("verus --version"), "the account asked the pinned release");
    assert.ok(!(await calls()).some(call => call.startsWith("verus ")), "and never the other release");
});

test("a bundle in the tools folder that isn't the pinned release, its version.json naming another commit, never goes first on PATH: the trusted Verus on PATH runs, and nothing is installed", async t => {
    // A trusted folder on PATH holds the pinned release's verus; the tools folder holds a bundle of another commit.
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    const otherCalls = join(dirname(crate), "other-calls.log");
    const other = join(env.PDD_KIT_TOOLS_HOME!, "verus", verusRelease.version, ".verus", here);
    await bundleIn(other, otherCalls);
    await writeFile(join(other, "version.json"), JSON.stringify({ verus: { version: verusRelease.version, commit: "0".repeat(40) } }));
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n");
    const run = await tool(env, "trust", ["--crate", crate, "--expect", join(crate, "trusted.txt")]);
    assert.equal(verdict(run.out), `trust account: matches ${join(crate, "trusted.txt")}`, run.out);
    assert.doesNotMatch(run.out, /installed Verus/, "nothing is installed");
    assert.ok((await calls()).some(call => call === "verus --version"), "the account asked the trusted verus on PATH");
    assert.equal(await readFile(otherCalls, "utf8").catch(() => ""), "", "and never the bundle of another commit");
});

test("verus trust checks the archive before installing Verus, reports the first installation and reuses it offline", async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }], null);
    // The folder fakeProject made, which removes it after the test: crate is <root>/verified/verus.
    const root = dirname(dirname(crate));
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n");
    const platform = platformOf();
    const rust = join(env.PDD_KIT_TOOLS_HOME!, "rust", verusRust.version);
    const toolchain = join(rust, "rustup", "toolchains", verusToolchain);
    const [bin] = env.PATH!.split(delimiter);
    await cp(bin!, join(rust, "bin"), { recursive: true });
    writeStandIn(join(rust, "bin", "rustc"), `#!/bin/sh\necho "rustc $*" >> ${JSON.stringify(join(root, "calls.log"))}\nprintf '%s\\n' ${JSON.stringify(toolchain)}\n`);
    for (const name of ["rustup", "rustdoc"]) writeStandIn(join(rust, "bin", name), "#!/bin/sh\nexit 1\n");
    await cp(join(env.RUSTUP_HOME!, "toolchains", "fake"), toolchain, { recursive: true });
    await cp(join(rust, "bin"), join(toolchain, "bin"), { recursive: true });
    await writeFile(join(rust, "pdd-kit-build.json"), JSON.stringify({ tool: "rust", version: verusRust.version, platform }));

    const staged = join(root, "staged", here);
    const files = await bundleIn(staged, join(dirname(crate), "calls.log"));
    await writeFile(join(staged, "version.json"), JSON.stringify({ verus: { version: verusRelease.version, commit: verusRelease.commit, toolchain: verusToolchain } }));
    for (const name of ["cargo-verus", "rust_verify"]) files.push(...writeStandIn(join(staged, name), "#!/bin/sh\nexit 1\n").map(path => basename(path)));
    const archive = zip([
        { name: "pdd-kit-build.json", content: JSON.stringify({ tool: "verus", version: verusRelease.version, platform }) },
        ...await Promise.all(files.map(async name => ({ name: `.verus/${here}/${name}`, content: await readFile(join(staged, name)), mode: name === "version.json" ? 0o100644 : 0o100755 }))),
    ]);
    const file = `verus-${verusRelease.version}-${platform}.zip`;
    const sha256 = createHash("sha256").update(archive).digest("hex");
    const pin = verusTool.artifacts;
    verusTool.artifacts = () => ({ base: pathToFileURL(root).href + "/", files: { [platform]: { file, sha256, into: "." } } });
    t.after(() => { verusTool.artifacts = pin; });
    writeStandIn(join(root, "node"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} "$@"\n`);
    const fromCache = { ...env, PATH: root, RUSTUP_HOME: "", RUSTUP_TOOLCHAIN: "", RUSTUP_AUTO_INSTALL: "" };
    const run = (offline: "0" | "1") => tool({ ...fromCache, ATOMIC_OFFLINE: offline }, "trust", ["--crate", crate, "--expect", join(crate, "trusted.txt")]);
    const folder = join(env.PDD_KIT_TOOLS_HOME!, "verus", verusRelease.version, ".verus", here);
    await writeFile(join(root, file), "not the pinned zip");
    const refused = await run("0");
    assert.equal(refused.code, 1, refused.out);
    assert.ok(refused.out.includes(`not the ${sha256} pdd-kit pins, so nothing was installed`), refused.out);
    await assert.rejects(readdir(folder), { code: "ENOENT" });
    assert.deepEqual(await calls(), []);
    await writeFile(join(root, file), archive);
    const first = await run("0");
    assert.ok(first.out.startsWith(`note: installed Verus ${verusRelease.version}, the release pdd-kit pins, in ${folder}, its SHA-256 checked first\n`), first.out);
    assert.equal(verdict(first.out), `trust account: matches ${join(crate, "trusted.txt")}`, first.out);
    assert.ok((await calls()).some(call => call.startsWith("cargo verus verify")), "the account ran the installed Verus");
    await rm(join(root, file));
    const again = await run("1");
    assert.doesNotMatch(again.out, /installed Verus/, "a release already in the tools folder is used as it is");
    assert.equal(verdict(again.out), `trust account: matches ${join(crate, "trusted.txt")}`, again.out);
});

test("pdd-kit tool verus trust-gate writes the gate into the project's .github/pdd-kit/, says when it is already current, rewrites a stale one; --check compares without writing and exits 1 unless it is current and serves Verus", async t => {
    const root = temporary("pdd-kit-trust-gate-write-");
    t.after(() => rm(root, { recursive: true, force: true }));
    const folder = join(root, ".github", "pdd-kit");
    const written = join(folder, trustGateFile);
    const run = (...args: string[]) => tool({}, "trust-gate", ["--dir", folder, ...args]);
    const current = await verusGate();

    let result = await run("--check");
    assert.equal(result.code, 1, "--check, none yet");
    assert.match(result.out, /trust-gate\.mjs, the trust gate the backend's CI step runs, doesn't exist: write it with `pdd-kit tool verus trust-gate`/);
    assert.equal(await readFile(written, "utf8").catch(() => undefined), undefined, "--check writes nothing");

    result = await run();
    assert.equal(result.code, 0, "the folder needs no Cargo.toml");
    assert.match(result.out, /^Wrote .*trust-gate\.mjs for verus\.\nCommit it: each backend's CI step runs `node \.github\/pdd-kit\/trust-gate\.mjs <backend> …`/);
    assert.equal(await readFile(written, "utf8"), current);

    for (const args of [[], ["--check"]]) {
        result = await run(...args);
        assert.equal(result.code, 0, `current, ${args.join(" ")}`);
        assert.match(result.out, /trust-gate\.mjs is the current trust gate for verus\./);
    }

    await writeFile(written, current.replace(/\n/g, "\r\n"));
    result = await run("--check");
    assert.equal(result.code, 0, "the same gate checked out with CRLF line endings is current");

    await writeFile(written, current.replace("trust account: justified", "trust account: agrees"));
    result = await run("--check");
    assert.equal(result.code, 1, "--check, stale");
    assert.match(result.out, /isn't the trust gate this pdd-kit writes, so CI may decide otherwise than prove: write it again with `pdd-kit tool verus trust-gate`/);
    assert.notEqual(await readFile(written, "utf8"), current, "--check leaves it as it was");
    result = await run();
    assert.equal(result.code, 0);
    assert.match(result.out, /^Rewrote .*trust-gate\.mjs for verus/);
    assert.equal(await readFile(written, "utf8"), current);
});

test("in place, with no trust list: the tool and the committed script decide alike that every assumption carries its TRUSTED comment, on the whole crate and on the files one plan owns, and fail alike on one without or on a stray", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    await mkdir(join(crate, ".github", "pdd-kit"), { recursive: true });
    await writeFile(join(crate, ".github", "pdd-kit", trustGateFile), await verusGate());
    // The log's two assumptions sit at src/io.rs:7 and src/io.rs:15.
    const io = (lemma: string) => [
        "use vstd::prelude::*;",
        "",
        "verus! {",
        "",
        "// TRUSTED: reads standard input, which no proof models.",
        "#[verifier::external_body]",
        "pub fn read_input() -> u64 { 0 }",
        "",
        "pub mod lemmas {",
        "    use vstd::prelude::*;",
        "",
        "",
        lemma,
        "    #[verifier::external_body]",
        "    pub proof fn read_input() {}",
        "}",
        "",
        "} // verus!",
        "",
    ].join("\n");
    const both = async (args: string[]) => {
        const toolRun = await tool(env, "trust", ["--crate", crate, ...args]);
        const scriptRun = await script(crate, ["--crate", crate, ...args], env, 120_000, join(crate, ".github", "pdd-kit", trustGateFile));
        const scriptOut = `${scriptRun.out}${scriptRun.err}`;
        assert.equal(sameRun(scriptOut), sameRun(toolRun.out), args.join(" "));
        assert.equal(toolRun.code, scriptRun.code, `${args.join(" ")}: the tool and the committed gate exit alike`);
        return { out: toolRun.out, code: scriptRun.code };
    };
    await writeFile(join(crate, "src", "io.rs"), io(""));
    let run = await both([]);
    assert.match(run.out, /^MISSING {4}external_body increment::io::lemmas::read_input {2}src\/io\.rs:15 {2}\(no "\/\/ TRUSTED: <why>" in the comments directly above it\)/m);
    assert.match(run.out, /^justified {2}external_body increment::io::read_input {2}src\/io\.rs:7 {2}\/\/ TRUSTED: reads standard input/m);
    assert.match(verdict(run.out) ?? "", notJustified);
    assert.equal(run.code, 1);
    run = await both(["--files", "src/lib.rs"]);
    assert.match(run.out, /^note: no TRUSTED comment on external_body increment::io::lemmas::read_input {2}src\/io\.rs:15, in a file this plan doesn't own$/m);
    assert.equal(verdict(run.out), "trust account: justified", "a plan that owns only src/lib.rs isn't held to io.rs's comments");
    assert.equal(run.code, 0);

    await writeFile(join(crate, "src", "io.rs"), io("    // TRUSTED: the lemma the input's bound rests on, stated by the reader's documentation."));
    run = await both([]);
    assert.equal(verdict(run.out), "trust account: justified");
    assert.equal(run.code, 0);

    await writeFile(join(crate, "src", "lib.rs"), "// TRUSTED: nothing here is trusted.\npub fn increment(x: u64) -> u64 { x + 1 }\n");
    run = await both([]);
    assert.match(run.out, /^STRAY {6}src\/lib\.rs:1 {2}"\/\/ TRUSTED: nothing here is trusted\." sits on nothing the verifier takes on trust/m);
    assert.match(verdict(run.out) ?? "", notJustified);
    assert.equal(run.code, 1);
});

test("in place: Verus's own results of the target's crate, of the entire crate, are the evidence that a target was verified, so a run that writes its log and exits 0 but no results, results of part of the crate, output the runner cut short, or a binary's run with the results of the library it links alone, leaves the target unproved, where the account was justified", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir"), quiet: true }] }]);
    // The log's two assumptions, at src/io.rs:7 and src/io.rs:15, each with its TRUSTED comment.
    await writeFile(join(crate, "src", "io.rs"), [
        "use vstd::prelude::*;", "", "verus! {", "", "// TRUSTED: reads standard input, which no proof models.", "#[verifier::external_body]", "pub fn read_input() -> u64 { 0 }", "",
        "pub mod lemmas {", "    use vstd::prelude::*;", "", "", "    // TRUSTED: the lemma the input's bound rests on, stated by the reader's documentation.", "    #[verifier::external_body]", "    pub proof fn read_input() {}", "}", "", "} // verus!", "",
    ].join("\n"));
    const run = await tool(env, "trust", ["--crate", crate]);
    assert.match(run.out, /^justified {2}external_body increment::io::read_input {2}src\/io\.rs:7 /m, run.out);
    assert.match(run.out, /^UNPROVEN {3}increment --lib {2}verified increment --lib: the tools' output holds no evidence for it$/m, run.out);
    assert.notEqual(verdict(run.out), "trust account: justified", run.out);
    assert.equal(run.code, 1, run.out);
    // Results of part of the crate, with no error, are no evidence of the rest: the target stays unproved, and refused.
    await writeFile(join(crate, "..", "..", "packages.json"), JSON.stringify([{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir"), partial: true }] }]));
    const partial = await tool(env, "trust", ["--crate", crate]);
    assert.match(partial.out, /^PARTIAL {4}increment --lib: Verus verified only part of a crate/m, partial.out);
    assert.match(partial.out, /^UNPROVEN {3}increment --lib {2}verified increment --lib: /m, partial.out);
    assert.equal(partial.code, 1, partial.out);
    await writeFile(join(crate, "..", "..", "packages.json"), JSON.stringify([{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]));
    const whole = await tool(env, "trust", ["--crate", crate]);
    assert.equal(verdict(whole.out), "trust account: justified", whole.out);
    // Output the runner cut short is never read as the target's whole results.
    const cut = await withVariables(env, () => trustAccount(crate, undefined, async (argv, options) => {
        const result = await spawnCommand(argv, options);
        return argv.includes("--output-json") ? { ...result, stdout_truncated: true as const } : result;
    }, verusRelease));
    assert.match(cut.lines.join("\n"), /^INCOMPLETE increment --lib: the runner cut its standard output short/m, cut.lines.join("\n"));
    assert.match(cut.lines.join("\n"), /^UNPROVEN {3}increment --lib {2}verified increment --lib: /m, cut.lines.join("\n"));
    assert.equal(cut.matches, false);
    // So is output a process the run started still held open when the runner stopped reading it.
    await writeFile(join(crate, "..", "..", "packages.json"), JSON.stringify([{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir"), held: true }] }]));
    const held = await tool(env, "trust", ["--crate", crate]);
    assert.match(held.out, /^INCOMPLETE increment --lib: the runner cut its standard output short/m, held.out);
    assert.match(held.out, /^UNPROVEN {3}increment --lib {2}verified increment --lib: /m, held.out);
    // A binary's run writes its library's results too, so its library's alone are no evidence of the binary,
    // and a binary's results of part of its crate, beside its library's whole ones, are no evidence of it either.
    const withBinary = (binary: Partial<FakeTarget>, library: Partial<FakeTarget> = {}) => JSON.stringify([{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir"), ...library }, { kind: "bin", name: "tool", src: "src/lib.rs", log: vir("lemmas-and-io.vir"), ...binary }] }]);
    await writeFile(join(crate, "..", "..", "packages.json"), withBinary({ lone: true }));
    const lone = await tool(env, "trust", ["--crate", crate]);
    assert.match(lone.out, /^UNPROVEN {3}increment --bin tool {2}verified increment --bin tool: /m, lone.out);
    assert.doesNotMatch(lone.out, /^UNPROVEN {3}increment --lib/m, lone.out);
    await writeFile(join(crate, "..", "..", "packages.json"), withBinary({ partial: true }));
    const partialBinary = await tool(env, "trust", ["--crate", crate]);
    assert.match(partialBinary.out, /^PARTIAL {4}increment --bin tool: /m, partialBinary.out);
    assert.match(partialBinary.out, /^UNPROVEN {3}increment --bin tool {2}verified increment --bin tool: /m, partialBinary.out);
    await writeFile(join(crate, "..", "..", "packages.json"), withBinary({}));
    const both = await tool(env, "trust", ["--crate", crate]);
    assert.doesNotMatch(both.out, /^UNPROVEN|^PARTIAL/m, both.out);
    // A binary beside a library it doesn't link, a cdylib, builds the binary alone: its one document is its evidence.
    await writeFile(join(crate, "..", "..", "packages.json"), withBinary({}, { crateTypes: ["cdylib"] }));
    const unlinked = await tool(env, "trust", ["--crate", crate]);
    assert.doesNotMatch(unlinked.out, /^UNPROVEN|^PARTIAL/m, unlinked.out);
});

// The account keeps a renamed copy's run where Verus's VIR printer stopped on a non-ASCII identifier: the run it sets
// aside for it is no part of the account. A run that failed any other way stays the account's.
test("in place: a run the account sets aside for a renamed copy's, as Verus's VIR printer stopped on a non-ASCII identifier, puts nothing in the ledger, so what it printed that can't be read is no UNREAD line and the copy's run decides; a run that failed otherwise is never set aside", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir"), discarded: "printer" }] }]);
    await writeFile(join(crate, "src", "io.rs"), [
        "use vstd::prelude::*;", "", "verus! {", "", "// TRUSTED: reads standard input, which no proof models.", "#[verifier::external_body]", "pub fn read_input() -> u64 { 0 }", "",
        "pub mod lemmas {", "    use vstd::prelude::*;", "", "", "    // TRUSTED: the lemma the input's bound rests on, stated by the reader's documentation.", "    #[verifier::external_body]", "    pub proof fn read_input() {}", "}", "", "} // verus!", "",
    ].join("\n"));
    await writeFile(join(crate, "src", "named.rs"), "pub fn caf\u00e9() -> u64 { 0 }\n");
    const run = await tool(env, "trust", ["--crate", crate]);
    assert.match(run.out, /its sources have 1 non-ASCII identifier\(s\) \(caf\u00e9\)/, run.out);
    assert.doesNotMatch(run.out, /^UNREAD/m, run.out);
    assert.equal(verdict(run.out), "trust account: justified", run.out);
    // The source may spell the identifier decomposed, where rustc's panic spells it in NFC: it is still that identifier.
    await writeFile(join(crate, "src", "named.rs"), "pub fn cafe\u0301() -> u64 { 0 }\n");
    const decomposed = await tool(env, "trust", ["--crate", crate]);
    assert.match(decomposed.out, /its sources have 1 non-ASCII identifier\(s\) \(cafe\u0301\)/, decomposed.out);
    assert.equal(verdict(decomposed.out), "trust account: justified", decomposed.out);
    await writeFile(join(crate, "src", "named.rs"), "pub fn caf\u00e9() -> u64 { 0 }\n");
    // With no printer stop on that identifier, the first run is the account's: its line that can't be read, and its
    // failure, though a diagnostic quotes the panic's words.
    for (const discarded of ["other", "quoted"] as const) {
        await writeFile(join(crate, "..", "..", "packages.json"), JSON.stringify([{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir"), discarded }] }]));
        const other = await tool(env, "trust", ["--crate", crate]);
        assert.doesNotMatch(other.out, /non-ASCII identifier/, other.out);
        assert.match(other.out, /^UNREAD {5}increment --lib's output: "not a document"$/m, other.out);
        assert.match(verdict(other.out) ?? "", notJustified, other.out);
    }
});

// The committed gate's runner reads a command's output for a short grace once the command has exited, as the tool's does: a
// process it started that holds stdout or stderr open past that cuts the output short, and never holds the run.
test("the gate's runner stops reading a command's output soon after the command exits, and says which stream a process it started still held open", { skip: process.platform === "win32" ? "sh's background jobs are POSIX's" : false }, async () => {
    // Had it waited for the stream to close, it would have read it whole: a stream marked cut short is one it stopped reading.
    const seen = (result: Awaited<ReturnType<typeof spawnCommand>>) => ({ exit: result.exit_code, out: result.stdout, stdout: result.stdout_truncated, stderr: result.stderr_truncated, timedOut: result.timed_out });
    assert.deepEqual(seen(await spawnCommand(["sh", "-c", "echo out; (sleep 5) & exit 0"], { cwd: process.cwd() })), { exit: 0, out: "out\n", stdout: true, stderr: true, timedOut: false });
    assert.deepEqual(seen(await spawnCommand(["sh", "-c", "echo out; exec >&-; (sleep 5) & exit 0"], { cwd: process.cwd(), timeoutMs: 3_000 })), { exit: 0, out: "out\n", stdout: undefined, stderr: true, timedOut: false });
    assert.deepEqual(seen(await spawnCommand(["sh", "-c", "echo out"], { cwd: process.cwd() })), { exit: 0, out: "out\n", stdout: undefined, stderr: undefined, timedOut: false });
});

test("in place: each proof-oriented test, a function marked /// pdd_spot, needs a test target's verified run that checked its body, by where it starts and its name whatever disambiguator Verus's path adds, so a spec function or another function of its name is no evidence, and one no test target compiles is unproved where the account was justified, and a mark on no function is refused", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    await writeFile(join(crate, "src", "io.rs"), [
        "use vstd::prelude::*;", "", "verus! {", "", "// TRUSTED: reads standard input, which no proof models.", "#[verifier::external_body]", "pub fn read_input() -> u64 { 0 }", "",
        "pub mod lemmas {", "    use vstd::prelude::*;", "", "", "    // TRUSTED: the lemma the input's bound rests on, stated by the reader's documentation.", "    #[verifier::external_body]", "    pub proof fn read_input() {}", "}", "", "} // verus!", "",
    ].join("\n"));
    // The log's SPOT, increment::increment_spots::spot_increment_three, at spots/increment.rs:6.
    await mkdir(join(crate, "spots"));
    await writeFile(join(crate, "spots", "increment.rs"), ["use vstd::prelude::*;", "", "verus! {", "", "/// pdd_spot: three goes to four.", "fn spot_increment_three() {}", "", "} // verus!", ""].join("\n"));
    const proved = await tool(env, "trust", ["--crate", crate]);
    assert.equal(verdict(proved.out), "trust account: justified", proved.out);
    // Verus's path may add a disambiguator to the test's name (vdis%1%spot_…), as it does in a test target: the SPOT is
    // still the function it names.
    const disambiguated = join(crate, "..", "..", "disambiguated.vir");
    await writeFile(disambiguated, (await readFile(vir("lemmas-and-io.vir"), "utf8")).replace("::spot_increment_three", "::vdis%1%spot_increment_three"));
    await writeFile(join(crate, "..", "..", "packages.json"), JSON.stringify([{ name: "increment", targets: [{ kind: "lib", name: "increment", log: disambiguated }] }]));
    const named = await tool(env, "trust", ["--crate", crate]);
    assert.equal(verdict(named.out), "trust account: justified", named.out);
    // A spec function of the SPOT's place and name is no checked body: the SPOT stays unproved.
    const spec = await readFile(vir("lemmas-and-io.vir"), "utf8");
    const at = spec.indexOf("::spot_increment_three");
    await writeFile(disambiguated, spec.slice(0, at) + spec.slice(at).replace(":mode Exec", ":mode Spec"));
    const specOnly = await tool(env, "trust", ["--crate", crate]);
    assert.match(specOnly.out, /^UNPROVEN {3}spots\/increment\.rs:5 {2}spot spots\/increment\.rs:6:1::spot_increment_three: /m, specOnly.out);
    await writeFile(join(crate, "..", "..", "packages.json"), JSON.stringify([{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]));
    // Attributes between the mark and its function, brackets nested in them, leave the function the mark's. The log
    // places the function where its declaration starts, past them: line 7, column 1.
    const spotFile = (lines: string[]) => writeFile(join(crate, "spots", "increment.rs"), ["use vstd::prelude::*;", "", "verus! {", "", ...lines, "", "} // verus!", ""].join("\n"));
    const placed = (line: number, column: number) => writeFile(disambiguated, spec.replace("spots/increment.rs:6:1: 6:30", `spots/increment.rs:${line}:${column}: ${line}:${column + 29}`));
    await writeFile(join(crate, "..", "..", "packages.json"), JSON.stringify([{ name: "increment", targets: [{ kind: "lib", name: "increment", log: disambiguated }] }]));
    await placed(7, 1);
    await spotFile(["/// pdd_spot: three goes to four.", "#[allow(dead_code)] #[expect_args([1, 2])]", "fn spot_increment_three() {}"]);
    const attributed = await tool(env, "trust", ["--crate", crate]);
    assert.equal(verdict(attributed.out), "trust account: justified", attributed.out);
    // A character outside the Basic Multilingual Plane before the mark, two UTF-16 units and one character, moves neither
    // the attributes it blanks nor the column it reads.
    await placed(8, 1);
    await spotFile(["const \u{1d538}\u{1d538}: u8 = 0;", "/// pdd_spot: three goes to four.", "#[allow(dead_code)] #[expect_args([1, 2])]", "fn spot_increment_three() {}"]);
    const astral = await tool(env, "trust", ["--crate", crate]);
    assert.equal(verdict(astral.out), "trust account: justified", astral.out);
    // Verus's log starts a function at its visibility, else at its first Rust qualifier or `fn`, never at its own exec or
    // proof: `exec fn` at a line's start begins at column 6. A raw name (`r#…`) is the name without its prefix.
    await placed(6, 6);
    await spotFile(["/// pdd_spot: three goes to four.", "exec fn r#spot_increment_three() {}"]);
    const moded = await tool(env, "trust", ["--crate", crate]);
    assert.equal(verdict(moded.out), "trust account: justified", moded.out);
    await placed(6, 1);
    await spotFile(["/// pdd_spot: three goes to four.", "pub proof fn spot_increment_three() {}"]);
    const visible = await tool(env, "trust", ["--crate", crate]);
    assert.equal(verdict(visible.out), "trust account: justified", visible.out);
    // A checked function of the SPOT's name on the SPOT's own line, in another module, is no evidence for it either.
    const sameLine = "#[cfg(never)] fn spot_increment_three() { assert(false); } } mod a { fn spot_increment_three() {} }";
    await placed(6, sameLine.lastIndexOf("fn ") + 1);
    await spotFile(["mod b { /// pdd_spot: a SPOT no build compiles, beside a checked function of its name.", sameLine]);
    const sharedLine = await tool(env, "trust", ["--crate", crate]);
    assert.match(sharedLine.out, /^UNPROVEN {3}spots\/increment\.rs:5 {2}spot spots\/increment\.rs:6:15::spot_increment_three: /m, sharedLine.out);
    await writeFile(join(crate, "..", "..", "packages.json"), JSON.stringify([{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]));
    // A checked function of the SPOT's name elsewhere in its file is no evidence for it: a SPOT is its own declaration.
    await spotFile(["", "fn spot_increment_three() {}", "", "mod later {", "    /// pdd_spot: of the checked function's name, in a build none compiles.", "    #[cfg(never)]", "    fn spot_increment_three() { assert(false); }", "}"]);
    const elsewhere = await tool(env, "trust", ["--crate", crate]);
    assert.match(elsewhere.out, /^UNPROVEN {3}spots\/increment\.rs:9 {2}spot spots\/increment\.rs:11:5::spot_increment_three: /m, elsewhere.out);
    await spotFile(["/// pdd_spot: three goes to four.", "fn spot_increment_three() {}"]);
    await writeFile(join(crate, "src", "orphan.rs"), ["/// pdd_spot: a module no file declares, so no test target compiles it.", "#[test]", "fn spot_orphan() {}", ""].join("\n"));
    const orphan = await tool(env, "trust", ["--crate", crate]);
    assert.match(orphan.out, /^UNPROVEN {3}src\/orphan\.rs:1 {2}spot src\/orphan\.rs:3:1::spot_orphan: the tools' output holds no evidence for it$/m, orphan.out);
    assert.doesNotMatch(orphan.out, /^UNPROVEN .*spot_increment_three/m, orphan.out);
    assert.match(verdict(orphan.out) ?? "", notJustified, orphan.out);
    await writeFile(join(crate, "src", "orphan.rs"), ["/// pdd_spot: a mark on a constant, which no test is.", "const ORPHAN: u8 = 1;", ""].join("\n"));
    const misplaced = await tool(env, "trust", ["--crate", crate]);
    assert.match(misplaced.out, /^SPOT FORM {2}.*src\/orphan\.rs:1 {2}a \/\/\/ pdd_spot doc line that no function follows/m, misplaced.out);
    assert.match(verdict(misplaced.out) ?? "", notJustified, misplaced.out);
});

/** The documents a run's standard output holds, each from a line `{` to a line `}`, as `--output-json` writes them. */
const documentBlocks = (stdout: string): { start: number; end: number }[] => {
    const lines = stdout.split("\n");
    const blocks: { start: number; end: number }[] = [];
    for (let at = 0; at < lines.length; at++) {
        if (lines[at] !== "{") continue;
        const end = lines.indexOf("}", at);
        blocks.push({ start: at, end });
        at = end;
    }
    return blocks;
};

// The evidence-ablation suite: on a crate the account justifies, with and without a trust list, each piece of evidence
// Verus's runs give is taken away in turn, each such run's success too, and an unknown line is added to each run's
// output. Every variant must leave the account unjustified: a verdict that still holds rests on something other than
// the evidence it names.
test("evidence ablation: each document a target's run writes, its exit status, its VIR log, and an unknown line in its output, taken away or added in turn, leaves the account unjustified, with or without a trust list, where it was justified whole", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }, { kind: "bin", name: "tool", src: "src/lib.rs", log: vir("lemmas-and-io.vir") }] }]);
    await writeFile(join(crate, "src", "io.rs"), [
        "use vstd::prelude::*;", "", "verus! {", "", "// TRUSTED: reads standard input, which no proof models.", "#[verifier::external_body]", "pub fn read_input() -> u64 { 0 }", "",
        "pub mod lemmas {", "    use vstd::prelude::*;", "", "", "    // TRUSTED: the lemma the input's bound rests on, stated by the reader's documentation.", "    #[verifier::external_body]", "    pub proof fn read_input() {}", "}", "", "} // verus!", "",
    ].join("\n"));
    // The log's SPOT, increment::increment_spots::spot_increment_three, at spots/increment.rs:6, so the test build's run is evidence too.
    await mkdir(join(crate, "spots"));
    await writeFile(join(crate, "spots", "increment.rs"), ["use vstd::prelude::*;", "", "verus! {", "", "/// pdd_spot: three goes to four.", "fn spot_increment_three() {}", "", "} // verus!", ""].join("\n"));
    const list = join(crate, "trusted.txt");
    await writeFile(list, "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n");
    // The runs whose output is evidence: Verus's runs of a target with --output-json, each known by its arguments but for
    // its log's folder, a new one each run; the account may start runs in any order.
    const evidence = (argv: readonly string[]) => argv.includes("--output-json");
    const runKey = (argv: readonly string[]) => argv.map((arg, at) => argv[at - 1] === "--log-dir" ? "<logs>" : arg).join(" ");
    /** Each variant the account still justified or matched. */
    const held: string[] = [];
    // On Windows each account also reads its folders' access lists through PowerShell, which takes a second or more to
    // start, at its first look and again before each cleanup, so all 38 accounts take over two minutes there. What the
    // ablations check doesn't depend on the system, and other systems run them all; on Windows each run gets one
    // ablation, a different one for each run, without a trust list: 5 accounts.
    const windows = process.platform === "win32";
    for (const expect of windows ? [undefined] : [undefined, list]) {
        const whole: { argv: readonly string[]; stdout: string }[] = [];
        const baseline = await withVariables(env, () => trustAccount(crate, expect, async (argv, options) => {
            const result = await spawnCommand(argv, options);
            whole.push({ argv, stdout: result.stdout });
            return result;
        }, verusRelease));
        assert.equal(baseline.matches, true, baseline.lines.join("\n"));
        const runs = whole.flatMap(call => evidence(call.argv) ? [{ key: runKey(call.argv), documents: documentBlocks(call.stdout).length }] : []);
        assert.deepEqual(runs.map(run => run.documents).sort(), [1, 1, 2, 2], "the library's and the binary's runs and their test builds' runs, a binary's with its library's document");
        type Ablation = { name: string; change: (result: CommandResult, argv: readonly string[]) => Promise<CommandResult> | CommandResult };
        const ablations = (documents: number): Ablation[] => [
            { name: "its exit status set to 1", change: result => ({ ...result, exit_code: 1 }) },
            { name: "an unknown line added to its output", change: result => ({ ...result, stdout: `${result.stdout}an unknown line\n` }) },
            { name: "its VIR log taken away", change: async (result, argv) => { await rm(join(argv[argv.indexOf("--log-dir") + 1]!, "crate.vir"), { force: true }); return result; } },
            ...Array.from({ length: documents }, (_, which): Ablation => ({ name: `its document ${which + 1} taken away`, change: result => {
                const block = documentBlocks(result.stdout)[which]!;
                const lines = result.stdout.split("\n");
                return { ...result, stdout: [...lines.slice(0, block.start), ...lines.slice(block.end + 1)].join("\n") };
            } })),
        ];
        for (const [at, run] of runs.entries()) {
            const each = ablations(run.documents);
            for (const ablation of windows ? [each[at % each.length]!] : each) {
                let applied = 0;
                const ablated = await withVariables(env, () => trustAccount(crate, expect, async (argv, options) => {
                    const result = await spawnCommand(argv, options);
                    if (runKey(argv) !== run.key) return result;
                    applied++;
                    return await ablation.change(result, argv);
                }, verusRelease));
                const name = `${expect === undefined ? "without" : "with"} a trust list, ${run.key.replace(/ --target-dir \S+/, "")}: ${ablation.name}`;
                assert.equal(applied, 1, name);
                if (ablated.matches) held.push(name);
            }
        }
    }
    assert.deepEqual(held, []);
});

// The tool exits 125 where the gate exits 1 when cargo refused the crate before Verus verified anything: mutate counts
// such a mutant unviable, and CI's step fails on either.
test("pdd-kit tool verus trust and the committed gate exit 0 exactly when the account is justified or matches its list, 1 when it isn't or can't be read (the tool 125 when cargo refused the crate), and 2 when --crate isn't a folder", async t => {
    const lemmas = "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n";
    const io = (comment: string) => ["use vstd::prelude::*;", "", "verus! {", "", "// TRUSTED: reads standard input, which no proof models.", "#[verifier::external_body]", "pub fn read_input() -> u64 { 0 }", "", "pub mod lemmas {", "    use vstd::prelude::*;", "", "", comment, "    #[verifier::external_body]", "    pub proof fn read_input() {}", "}", "", "} // verus!", ""].join("\n");
    const rows: { name: string; log?: string; io?: string; list?: string; crate?: (crate: string) => string; code: number; toolCode?: number }[] = [
        { name: "every assumption carries its TRUSTED comment", log: "lemmas-and-io.vir", io: io("    // TRUSTED: the lemma the input's bound rests on."), code: 0 },
        { name: "the account matches the trust list", log: "lemmas-and-io.vir", list: lemmas, code: 0 },
        { name: "an assumption has no TRUSTED comment", log: "lemmas-and-io.vir", io: io(""), code: 1 },
        { name: "the account differs from the trust list", log: "lemmas-and-io.vir", list: "external_body increment::io::read_input\n", code: 1 },
        { name: "Verus stops before writing its log", code: 1, toolCode: 125 },
        { name: "--crate names no folder", log: "lemmas-and-io.vir", crate: crate => join(crate, "absent"), code: 2 },
    ];
    for (const row of rows) {
        const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", ...row.log === undefined ? {} : { log: vir(row.log) } }] }]);
        await commitGate(crate);
        if (row.io !== undefined) await writeFile(join(crate, "src", "io.rs"), row.io);
        if (row.list !== undefined) await writeFile(join(crate, "trusted.txt"), row.list);
        const args = ["--crate", row.crate?.(crate) ?? crate, ...row.list === undefined ? [] : ["--expect", join(crate, "trusted.txt")]];
        const toolRun = await tool(env, "trust", args);
        const scriptRun = await script(crate, args, env);
        assert.equal(toolRun.code, row.toolCode ?? row.code, `${row.name}, the tool: ${toolRun.out}`);
        assert.equal(scriptRun.code, row.code, `${row.name}, the gate: ${scriptRun.out}${scriptRun.err}`);
        if (row.code === 2) assert.match(toolRun.out, /^--crate \S+absent isn't a folder\. Name the folder that holds the project\./, row.name);
    }
});

test("a --files list must name sources the account reads: a typo, a folder the files aren't in, or an empty list never makes the TRUSTED check vacuous", async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    await commitGate(crate);
    // The log's two assumptions sit at src/io.rs:7 and src/io.rs:15; the one at 15 has no TRUSTED comment.
    await writeFile(join(crate, "src", "io.rs"), [
        "use vstd::prelude::*;", "", "verus! {", "",
        "// TRUSTED: reads standard input, which no proof models.", "#[verifier::external_body]", "pub fn read_input() -> u64 { 0 }", "",
        "pub mod lemmas {", "    use vstd::prelude::*;", "", "", "", "    #[verifier::external_body]", "    pub proof fn read_input() {}", "}", "", "} // verus!", "",
    ].join("\n"));
    const limited = async (files: string) => await tool(env, "trust", ["--crate", crate, "--files", files]);
    const committed = async (files: string) => await script(crate, ["--crate", crate, "--files", files], env);
    const owned = await limited("src/io.rs");
    assert.match(owned.out, /^MISSING {4}external_body increment::io::lemmas::read_input {2}src\/io\.rs:15 /m, "the file that is named is held to its comments");
    assert.match(verdict(owned.out) ?? "", notJustified);
    for (const [files, names] of [["src/oi.rs", "src/oi.rs"], ["io.rs", "io.rs"], ["lib/", "lib/"], ["src/io.rs,src/oi.rs", "src/oi.rs"]] as const) {
        const run = await limited(files);
        assert.ok(run.out.includes(`FILES      ${names} names no source the account read, so no TRUSTED comment was checked for it. The crate's sources: src/io.rs, src/lib.rs`), `${files}: ${run.out}`);
        assert.match(verdict(run.out) ?? "", notJustified, files);
        const scriptRun = await committed(files);
        assert.equal(scriptRun.code, 1, `${files}: the committed script fails too`);
        assert.ok(scriptRun.out.includes(`FILES      ${names} names no source`), `${files}: ${scriptRun.out}`);
    }
    const before = (await calls()).length;
    for (const files of [",", " ", " , "]) {
        const run = await limited(files);
        assert.equal(run.code, 2, `${JSON.stringify(files)}: ${run.out}`);
        assert.match(run.out, /--files names no file: list the files the check is limited to, separated by commas/, JSON.stringify(files));
        const scriptRun = await committed(files);
        assert.equal(scriptRun.code, 2, JSON.stringify(files));
        assert.match(scriptRun.err, /^trust-gate\.mjs verus: --files names no file: list the files the check is limited to, separated by commas\.\n/, JSON.stringify(files));
    }
    // A trust list is compared with the whole crate's account, so --files beside --expect would limit nothing.
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n");
    const both = await tool(env, "trust", ["--crate", crate, "--expect", join(crate, "trusted.txt"), "--files", "src/oi.rs"]);
    assert.equal(both.code, 2, both.out);
    assert.match(both.out, /--files and --expect can't be given together: --expect compares the whole crate's account with the trust list, so --files would limit nothing/);
    const bothScript = await script(crate, ["--crate", crate, "--expect", "trusted.txt", "--files", "src/oi.rs"], env);
    assert.equal(bothScript.code, 2, `${bothScript.out}${bothScript.err}`);
    assert.match(bothScript.err, /^trust-gate\.mjs verus: --files and --expect can't be given together: --expect compares the whole crate's account with the trust list, so --files would limit nothing\.\n/);
    assert.equal((await calls()).length, before, "an empty list, or --files beside --expect, runs nothing");
});

test("a crate with a spec module keeps every spec of outside code in it, where Verus refuses a second spec of one type", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("items.vir") }] }]);
    const items = await tool(env, "trust", ["--crate", crate]);
    assert.doesNotMatch(items.out, /OUTSIDE THE SPEC MODULE/, "with no spec module, as in the earlier layout, nothing is said");
    await writeFile(join(crate, "src", "verus_specs.rs"), "use vstd::prelude::*;\nverus! {}\n");
    const run = await tool(env, "trust", ["--crate", crate]);
    assert.match(run.out, /OUTSIDE THE SPEC MODULE assume_specification core::time::impl&%0::as_secs {2}src\/lib\.rs:\d+/);
});

test("pdd-kit tool verus trust --expect notes a committed trust gate that is missing, doesn't serve Verus, or isn't the one this pdd-kit writes, and still ends with the verdict", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    const list = join(crate, "trusted.txt");
    await writeFile(list, "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n");
    const committed = join(crate, ".github", "pdd-kit", trustGateFile);
    const missing = await toolAccount(crate, list, env);
    assert.match(missing, /^note: .*trust-gate\.mjs, the trust gate the backend's CI step runs, doesn't exist: write it with `pdd-kit tool verus trust-gate`/);
    assert.equal(verdict(missing), `trust account: matches ${list}`);
    await mkdir(dirname(committed), { recursive: true });
    await writeFile(committed, await trustGateScript(new Set(["lemmascript"])));
    const unserved = await toolAccount(crate, list, env);
    assert.match(unserved, /^note: .*trust-gate\.mjs serves lemmascript, not verus, so that backend's CI step fails: write it again with `pdd-kit tool verus trust-gate` and commit it, which adds verus\./);
    await writeFile(committed, (await verusGate()).replace("trust account: justified", "trust account: agrees"));
    const stale = await toolAccount(crate, list, env);
    assert.match(stale, /^note: .*trust-gate\.mjs isn't the trust gate this pdd-kit writes/);
    assert.equal(verdict(stale), `trust account: matches ${list}`);
    await writeFile(committed, (await verusGate()).replace(/\n/g, "\r\n"));
    assert.doesNotMatch(await toolAccount(crate, list, env), /^note: /m, "none for the current gate checked out with CRLF line endings");
    await writeFile(committed, await verusGate());
    assert.doesNotMatch(await toolAccount(crate, list, env), /^note: /m, "none when it is current");
    const account = await tool(env, "trust", ["--crate", crate]);
    assert.doesNotMatch(account.out, /^note: /m, "nor without --expect");
});

test("prove, for a crate of the earlier layout with its trusted.txt, fails under CI (CI set to anything but empty, 0 or false) when the project's committed .github/pdd-kit/trust-gate.mjs isn't the one this pdd-kit writes, and only notes it elsewhere", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::lemmas::read_input\nexternal_body increment::io::read_input\n");
    const shim = join(dirname(crate), "pdd-kit-bin");
    await mkdir(shim);
    writeStandIn(join(shim, "pdd-kit"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(repository, "bin/pdd-kit.mjs"))} "$@"\n`);
    const prove = (ci: string | undefined) => execFileAsync(verusProve.argv[0]!, verusProve.argv.slice(1), { cwd: crate, env: { ...process.env, ...env, PATH: `${shim}${delimiter}${env.PATH}`, CI: ci ?? "" }, timeout: 300_000 })
        .then(result => ({ code: 0, out: `${result.stdout}${result.stderr}` }), (error: { code: number; stdout: string; stderr: string }) => ({ code: error.code, out: `${error.stdout}${error.stderr}` }));
    const committed = join(crate, ".github", "pdd-kit", trustGateFile);
    await mkdir(dirname(committed), { recursive: true });
    await writeFile(committed, (await verusGate()).replace("trust account: justified", "trust account: agrees"));
    for (const off of [undefined, "0", "false"]) {
        const local = await prove(off);
        assert.equal(local.code, 0, `CI=${off ?? ""}: ${local.out}`);
        assert.match(local.out, /note: .*isn't the trust gate this pdd-kit writes[\s\S]*trust account: matches trusted\.txt/);
    }
    const ci = await prove("true");
    assert.notEqual(ci.code, 0, "under CI the stale gate fails prove");
    assert.match(ci.out, /isn't the trust gate this pdd-kit writes, so CI may decide otherwise than prove: write it again with `pdd-kit tool verus trust-gate`/);
    await writeFile(committed, await verusGate());
    const current = await prove("true");
    assert.equal(current.code, 0, current.out);
});

test("prove fails exactly when the trust account isn't justified, printing it", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    await writeFile(join(crate, "trusted.txt"), "external_body increment::io::read_input\n");
    const shim = join(dirname(crate), "pdd-kit-bin");
    await mkdir(shim);
    writeStandIn(join(shim, "pdd-kit"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(repository, "bin/pdd-kit.mjs"))} "$@"\n`);
    const run = await execFileAsync(verusProve.argv[0]!, verusProve.argv.slice(1), { cwd: crate, env: { ...process.env, ...env, PATH: `${shim}${delimiter}${env.PATH}`, CI: "" }, timeout: 300_000 })
        .then(result => ({ code: 0, out: `${result.stdout}${result.stderr}` }), (error: { code: number; stdout: string; stderr: string }) => ({ code: error.code, out: `${error.stdout}${error.stderr}` }));
    assert.notEqual(run.code, 0, run.out);
    assert.match(run.out, /trust account: DIFFERS from trusted\.txt/);
});

const realVerus = process.env.PDD_VERUS_BIN === undefined ? "set PDD_VERUS_BIN to the verus binary of an unpacked release bundle to run tests against real Verus" : false;

test("real Verus, differential: on the fixture crate unchanged, with an injected external_body, assume, admit or assume_specification, with a trusted.txt line extra or missing, and with a non-ASCII name Verus's logger can't take, the committed gate and `pdd-kit tool verus trust --expect` print the same account and reach the same verdict", { skip: realVerus, timeout: 3_600_000 }, async t => {
    await ownTargetDir(t, "verus-differential");
    const commit = (JSON.parse(await readFile(join(dirname(process.env.PDD_VERUS_BIN!), "version.json"), "utf8")) as { verus: { commit: string } }).verus.commit;
    const dir = temporary("pdd-kit-verus-gate-real-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    await cp(join(fixtures, "project"), dir, { recursive: true });
    const crate = join(dir, "verified", "verus");
    const manifest = join(crate, "Cargo.toml");
    await writeFile(manifest, (await readFile(manifest, "utf8")).replace("VSTD_REVISION", commit));
    const out: string[] = [];
    assert.equal(await runTool("verus", "trust-gate", ["--dir", dirname(gatePath(crate))], { out: text => out.push(text), err: text => out.push(text) }), 0);
    assert.match(out.join(""), /Wrote .*trust-gate\.mjs for verus/);
    const spec = join(crate, "spec", "increment.rs");
    const original = await readFile(spec, "utf8");
    const stub = "external_body increment::increment_spec::increment\n";
    const cases: { name: string; source?: (text: string) => string; list: string; matches: boolean; shows?: RegExp }[] = [
        { name: "unchanged", list: `# the plan's stub\n${stub}`, matches: true },
        { name: "an injected external_body", source: text => `${text}\nverus! {\n#[verifier::external_body]\npub fn unlisted(x: u64) -> (r: u64) ensures r == x { x }\n}\n`, list: stub, matches: false, shows: /NOT LISTED external_body increment::increment_spec::unlisted/ },
        { name: "an injected assume", source: text => `${text}\nverus! {\npub proof fn assumed() ensures false { assume(false); }\n}\n`, list: stub, matches: false, shows: /NOT LISTED assume increment::increment_spec::assumed .* an assumption is never a trusted piece/ },
        { name: "an injected admit", source: text => `${text}\nverus! {\npub proof fn admitted() ensures false { admit(); }\n}\n`, list: stub, matches: false, shows: /NOT LISTED assume increment::increment_spec::admitted/ },
        { name: "an injected assume_specification", source: text => `${text}\nverus! {\npub assume_specification[ core::time::Duration::as_secs ](d: &core::time::Duration) -> u64;\n}\n`, list: stub, matches: false, shows: /NOT LISTED assume_specification core::time::impl&%0::as_secs/ },
        { name: "an extra trusted.txt line", list: `${stub}external_body increment::increment_spec::twice\n`, matches: false, shows: /LISTED BUT NOT FOUND external_body increment::increment_spec::twice/ },
        { name: "a missing trusted.txt line", list: "# nothing listed yet\n", matches: false, shows: /NOT LISTED external_body increment::increment_spec::increment/ },
        { name: "an injected external_body with a non-ASCII name, read from a renamed copy", source: text => `${text}\nverus! {\n#[verifier::external_body]\npub fn \u672a\u9a8c\u8bc1(x: u64) -> (r: u64) ensures r == x { x }\n}\n`, list: stub, matches: false, shows: /non-ASCII identifier[\s\S]*NOT LISTED external_body increment::increment_spec::\u672a\u9a8c\u8bc1/ },
    ];
    const env = { PATH: `${dirname(process.env.PDD_VERUS_BIN!)}${delimiter}${process.env.PATH ?? ""}` };
    const results: string[] = [];
    for (const entry of cases) {
        await writeFile(spec, entry.source ? entry.source(original) : original);
        await writeFile(join(crate, "trusted.txt"), entry.list);
        const list = join(crate, "trusted.txt");
        const toolOut = await toolAccount(crate, list, env, { timeoutMs: 1_500_000 });
        const scriptRun = await scriptAccount(crate, list, env, 1_500_000);
        assert.equal(sameRun(scriptRun.out), sameRun(toolOut), entry.name);
        assert.equal(verdict(toolOut), entry.matches ? `trust account: matches ${list}` : `trust account: DIFFERS from ${list}`, `${entry.name}\n${toolOut}`);
        assert.equal(scriptRun.code, entry.matches ? 0 : 1, entry.name);
        if (entry.shows) assert.match(toolOut, entry.shows, `${entry.name}\n${toolOut}`);
        if (entry.name === "an injected admit") {
            assert.equal((await script(crate, [`--expect=${list}`], env, 1_500_000)).code, 1, "--expect=<file> compares too");
            assert.equal((await script(crate, ["--expect"], env, 1_500_000)).code, 2, "a bare --expect is a mistake");
            assert.equal((await script(crate, ["--expected", list], env, 1_500_000)).code, 2, "an unknown option is a mistake");
        }
        results.push(`${entry.name}: tool "${verdict(toolOut)}", script exit ${scriptRun.code}, same output`);
    }
    t.diagnostic(results.join("\n"));
});

test("a binary whose own crate Verus's log shows nothing of is unverified glue, trusted as a whole: the account lists it and doesn't compare its expansions, a linking attribute in it still needs its TRUSTED comment, it is compared again the moment it holds one verified item, a crate whose every target is glue has nothing verified and fails, and a missing log is never taken for an empty one", async t => {
    // The library's log holds two assumptions, at src/io.rs:7 and src/io.rs:15, each with its comment in io.rs.
    const glueOutput = async (log: string | undefined, lib: string, library = true, rooted = true) => {
        // The stand-in builds the binary as src/lib.rs as it is, so that is its root file.
        const targets: FakeTarget[] = [...library ? [{ kind: "lib" as const, name: "increment", log: vir("lemmas-and-io.vir") }] : [], { kind: "bin", name: "tool", ...rooted ? { src: "src/lib.rs" } : {}, ...log === undefined ? {} : { log } }];
        const { crate, env } = await fakeProject(t, [{ name: "increment", targets }]);
        await writeFile(join(crate, "verifier-extra.rs"), "pub fn verifier_only() -> u64 { 0 }\n");
        await writeFile(join(crate, "src", "lib.rs"), lib);
        await writeFile(join(crate, "src", "io.rs"), ["", "", "", "", "// TRUSTED: reads standard input.", "#[verifier::external_body]", "pub fn read_input() -> u64 { 0 }", "", "pub mod lemmas {", "", "", "", "    // TRUSTED: the lemma of reading.", "    #[verifier::external_body]", "    pub proof fn read_input() {}", "}", ""].join("\n"));
        return (await tool(env, "trust", ["--crate", crate])).out;
    };
    const plain = "pub fn increment(x: u64) -> u64 { x + 1 }\n";
    const glue = await glueOutput(vir("lemmas-and-io.vir"), plain);
    assert.match(glue, /^unverified glue {2}increment --bin tool {2}the crate tool holds no code Verus verifies/m, "a log of its library's items only");
    assert.doesNotMatch(glue, /COMPILED ONLY FOR THE VERIFIER/, "its expansions aren't compared");
    assert.equal(verdict(glue), "trust account: justified", glue);

    const alone = await glueOutput(vir("lemmas-and-io.vir"), plain, false);
    assert.match(alone, /^unverified glue {2}increment --bin tool/m);
    assert.match(alone, /^NOTHING VERIFIED .*: no target of it holds a function or a type of its own that Verus verifies/m, "glue beside nothing verified is a crate with nothing to account for");
    assert.match(verdict(alone) ?? "", notJustified);

    const unlisted = await glueOutput(vir("lemmas-and-io.vir"), `${plain}#[no_mangle]\npub extern "C" fn hook() {}\n`);
    assert.match(unlisted, /^MISSING {4}#\[no_mangle\] on the item here, which links or installs it outside Rust's names/m);
    assert.match(unlisted, /^LINKING ATTRIBUTES IN GLUE increment --bin tool: what it builds holds #\[no_mangle\] on hook, which no TRUSTED attribute of the sources is on/m);
    assert.match(verdict(unlisted) ?? "", notJustified);
    const listed = await glueOutput(vir("lemmas-and-io.vir"), `${plain}// TRUSTED: the C runtime calls hook at start-up, and it does nothing.\n#[no_mangle]\npub extern "C" fn hook() {}\n`);
    assert.equal(verdict(listed), "trust account: justified", listed);
    const rootless = await glueOutput(vir("lemmas-and-io.vir"), `${plain}// TRUSTED: the C runtime calls hook at start-up, and it does nothing.\n#[no_mangle]\npub extern "C" fn hook() {}\n`, true, false);
    assert.match(rootless, /^UNREAD increment --bin tool: cargo metadata names no root file for the binary/m, "with no root file, no TRUSTED attribute can be told to stand for a linking attribute it builds");
    assert.match(verdict(rootless) ?? "", notJustified);

    const toolCrate = join(temporary("pdd-kit-glue-"), "tool-crate.vir");
    t.after(() => rm(dirname(toolCrate), { recursive: true, force: true }));
    await writeFile(toolCrate, (await readFile(vir("lemmas-and-io.vir"), "utf8")).replaceAll("increment::", "tool::"));
    const verified = await glueOutput(toolCrate, plain);
    assert.doesNotMatch(verified, /^unverified glue/m, "one function of its own makes it verified code");
    assert.match(verified, /^COMPILED ONLY FOR THE VERIFIER increment: pub fn verifier_only\(\) -> u64 \{0\}/m, "and its expansions are compared again");
    assert.match(verdict(verified) ?? "", notJustified);

    const missing = await glueOutput(undefined, plain);
    assert.doesNotMatch(missing, /^unverified glue/m);
    assert.match(missing, /Verus wrote no VIR log, so nothing was read/);
    assert.match(missing, /^INCOMPLETE a VIR log above couldn't be read/m);
    assert.match(verdict(missing) ?? "", notJustified);
});

test("pdd-kit tool verus trust with no cargo says cargo couldn't start, why, and to install Rust with rustup", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    const bin = env.PATH!.split(delimiter)[0]!;
    for (const program of new Set(["cargo", programFile("cargo")])) await rm(join(bin, program));
    const run = await tool({ ...env, PATH: [bin, dirname(process.execPath)].join(delimiter) }, "trust", ["--crate", crate]);
    // A launch looks a bare name up in PATH's absolute folders itself, and says it found none.
    const why = "cargo isn't in any absolute folder of PATH, so it wasn't started";
    assert.match(run.out, new RegExp(`cargo couldn't start in \\S+ \\(${why}\\): install Rust with rustup \\(the pdd-setup skill installs the toolchain Verus pins\\), then run this again`), run.out);
    assert.doesNotMatch(run.out, /cargo metadata failed in \S+: $/m, "never an empty reason");
});

test("pdd-kit tool verus trust with a cargo a signal stops says it was stopped, never that cargo couldn't start", { skip: process.platform === "win32" ? "Windows has no signals: a program stopped there has an exit code" : false }, async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    const bin = env.PATH!.split(delimiter)[0]!;
    await writeFile(join(bin, "cargo"), "#!/bin/sh\nkill -KILL $$\n", { mode: 0o755 });
    const run = await tool(env, "trust", ["--crate", crate]);
    assert.match(run.out, /cargo metadata failed in \S+, stopped by a signal: no exit code, with nothing on stderr/, run.out);
    assert.doesNotMatch(run.out, /couldn't start|install Rust/, "cargo started");
});

// The account runs Verus with --cfg pdd_refute="<name>"; a name that isn't a Rust identifier wouldn't read as written.
test("a refuted test whose name isn't a Rust identifier fails the account, and Verus never runs with it", async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    // An empty name too, which rustc accepts; a raw string's name is read as rustc reads it, and run.
    await writeFile(join(crate, "src", "lib.rs"), "#[cfg(pdd_refute = \"two words\")]\n#[test]\nfn odd() {}\n#[cfg(pdd_refute = \"\")]\n#[test]\nfn empty() {}\n#[cfg(pdd_refute = r#\"raw_name\"#)]\n#[test]\nfn raw() {}\n");
    const run = await tool(env, "trust", ["--crate", crate]);
    assert.equal(run.code, 1, run.out);
    assert.match(run.out, /REFUTE NAME "two words": a refuted test's name in #\[cfg\(pdd_refute = "<name>"\)\] must be a Rust identifier/);
    assert.match(run.out, /REFUTE NAME "": /);
    assert.deepEqual((await calls()).filter(line => line.includes("pdd_refute")).map(line => line.replace(/^.* -- /, "").replace(/ --log-dir \S+$/, "")), ["--cfg pdd_refute=\"raw_name\" --output-json --log vir"], "only the identifier is enabled");
});

// Verus rejects a refuted test only by failing with an error, in its own target's results, that points inside the test:
// an error count beside a success, a run a signal ended, an error elsewhere or in another file, rejects nothing. A
// `let pdd_refute` is a variable, never a refuted test.
test("a refuted test is refuted only by a failing run whose own target's error points inside it, and only its own #[cfg] on a #[test] names one", async t => {
    const windowsRun = process.platform === "win32";
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    await writeFile(join(crate, "src", "lib.rs"), [
        "#[cfg(pdd_refute = \"rejected\")]", "#[test]", "fn a() { assert(false); }",
        "#[cfg(pdd_refute = \"passes_with_errors\")]", "#[test]", "fn c() { assert(false); }",
        "#[cfg(pdd_refute = \"interrupted\")]", "#[test]", "fn d() { assert(false); }",
        "#[cfg(pdd_refute = \"elsewhere\")]", "#[test]", "fn f() { assert(false); }",
        "#[cfg(pdd_refute = \"other_file\")]", "#[test]", "fn g() { assert(false); }",
        "fn e() { let pdd_refute = true; let _ = pdd_refute; }",
        "#[cfg(pdd_refute = \"verified\")]", "#[test]", "fn h() { assert(false); }",
        "#[cfg(pdd_refute = \"named_elsewhere\")]", "#[test]", "fn k() { assert(false); }", "",
    ].join("\n"));
    // Verus's error, at a line of a file, the span the assertion's, as the pinned Verus prints it with --output-json.
    const errorAt = (line: number, file = "src/lib.rs") => verusRunOutput({ crate: "increment", errors: [{ file, line, column: 10, endColumn: 23 }] });
    await writeFile(join(crate, "refutes.json"), JSON.stringify({
        rejected: { out: errorAt(3), exit: 1 }, passes_with_errors: { out: errorAt(6), exit: 0 }, interrupted: windowsRun ? { out: errorAt(9), exit: 127 } : { out: errorAt(9), exit: 0, signal: true },
        elsewhere: { out: errorAt(16), exit: 1 }, other_file: { out: errorAt(15, "other/src/lib.rs"), exit: 1 },
        // A clean run whose VIR log declares the test's function verifies it; one that declares only a function of its
        // name elsewhere says nothing of it.
        verified: { out: verusRunOutput({ crate: "increment", functions: ["increment::h"] }), exit: 0, vir: verusLog([{ path: "increment::h", file: "src/lib.rs", line: 19 }]) },
        named_elsewhere: { out: verusRunOutput({ crate: "increment", functions: ["increment::m::k"] }), exit: 0, vir: verusLog([{ path: "increment::t%m::k", file: "src/lib.rs", line: 16 }]) },
    }));
    const run = await tool(env, "trust", ["--crate", crate]);
    assert.equal(run.code, 1, run.out);
    assert.match(run.out, /^refuted {4}rejected {2}/m);
    assert.match(run.out, /^NOT REFUTED passes_with_errors: [^\n]*the run exits 0 with 1 error/m);
    // A run that judged nothing, though its error points inside the test, is never credited: on POSIX one a signal ended;
    // on Windows, which has no signals (a process another ends exits with a code of the ender's choosing, such as 1, as a
    // failure does), one that couldn't run.
    assert.match(run.out, windowsRun ? /^NOT REFUTED interrupted: [^\n]*the run exited 127, a program that couldn't run/m : /^NOT REFUTED interrupted: [^\n]*the run was stopped by a signal/m);
    assert.match(run.out, /^NOT REFUTED elsewhere: [^\n]*none of them inside the refuted test/m);
    assert.match(run.out, /^NOT REFUTED other_file: [^\n]*none of them inside the refuted test/m);
    assert.match(run.out, /^NOT REFUTED verified: [^\n]*\(--lib --profile test: Verus verifies it\)/m);
    assert.match(run.out, /^NOT REFUTED named_elsewhere: [^\n]*Verus's VIR log for increment declares no function of the test/m);
    assert.doesNotMatch(run.out, /REFUTE NAME|REFUTE FORM/, "the variable names no refuted test");
    // Each refuted test is an obligation of its file in the account's ledger, which only Verus's rejection inside it covers.
    for (const [name, line] of [["passes_with_errors", 4], ["interrupted", 7], ["elsewhere", 10], ["other_file", 13], ["verified", 17], ["named_elsewhere", 20]] as const) {
        assert.match(run.out, new RegExp(`^UNPROVEN {3}src/lib\\.rs:${line} {2}refuted src/lib\\.rs::${name}: the tools' output holds no evidence for it$`, "m"), name);
    }
    assert.doesNotMatch(run.out, /refuted src\/lib\.rs::rejected:/, "Verus's rejection inside the test covers its obligation");
    // A spelling the account doesn't read, here a cfg_attr, is refused rather than left out.
    await writeFile(join(crate, "src", "forms.rs"), "#[cfg_attr(pdd_refute = \"attributed\", allow(dead_code))]\nfn b() {}\n");
    const forms = await tool(env, "trust", ["--crate", crate]);
    assert.match(forms.out, /^REFUTE FORM \S+forms\.rs line 1: pdd_refute = "attributed" outside an outer #\[cfg\(…\)\] attribute/m);
});

test("with no VIR log read, a TRUSTED comment can't be judged: it is UNJUDGED, never STRAY, and the account fails for the missing log", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment" }] }]);
    await writeFile(join(crate, "src", "lib.rs"), "// TRUSTED: reads standard input, which no proof models.\n#[verifier::external_body]\npub fn read_input() -> u64 { 0 }\n");
    const run = await tool(env, "trust", ["--crate", crate]);
    assert.equal(run.code, 125, "the tool fails, with 125: cargo refused the crate before Verus verified anything");
    assert.match(run.out, /Verus wrote no VIR log, so nothing was read/);
    assert.match(run.out, /^UNJUDGED {3}src\/lib\.rs:1 {2}"\/\/ TRUSTED: reads standard input, which no proof models\.": a VIR log wasn't read, so what the verifier takes on trust here is unknown$/m);
    assert.doesNotMatch(run.out, /^STRAY/m);
    assert.match(run.out, /^INCOMPLETE a VIR log above couldn't be read/m);
    assert.match(verdict(run.out) ?? "", notJustified);
});

test("a crate scaffold hasn't set up is reported as not set up, with the scaffold command, and Verus never runs on it", async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", metadata: null, targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    const run = await tool(env, "trust", ["--crate", crate]);
    assert.equal(run.code, 1, "the gate fails");
    const real = await realpath(crate);
    // The folder as a shell word, always quoted, as the proved quoter writes it.
    const realWord = `'${real}'`;
    assert.ok(run.out.includes(`NOT SET UP ${real}: package increment doesn't set verify = true under [package.metadata.verus], so Verus would check nothing in it. Run pdd-kit tool verus scaffold --crate ${realWord}, which sets it up, then run this again.\n`), run.out);
    assert.match(verdict(run.out) ?? "", notJustified, run.out);
    await commitGate(crate);
    const committed = await script(crate, ["--crate", crate], env);
    assert.equal(committed.code, 1, `${committed.out}${committed.err}`);
    assert.ok(committed.out.startsWith(`NOT SET UP ${real}: `), committed.out);
    // In a folder whose name the shell would split, the command still names it as one word when pasted.
    const spaced = join(dirname(crate), "my crate's copy");
    await cp(crate, spaced, { recursive: true });
    const quoted = await tool(env, "trust", ["--crate", spaced]);
    const word = /Run pdd-kit tool verus scaffold --crate (.+), which sets it up/.exec(quoted.out)?.[1];
    assert.ok(word !== undefined, quoted.out);
    // The shell parses the pasted word as it would on a command line: `set --` with it makes it the one argument. It reaches
    // the shell on its standard input, which hands it over byte for byte on Windows too.
    const parsed = spawnSync("sh", ["-c", 'IFS= read -r word; eval "set -- $word"; [ "$#" = 1 ] && printf %s "$1"'], { input: word!, encoding: "utf8" });
    assert.equal(parsed.stdout, await realpath(spaced), parsed.stderr);
    if (process.platform !== "win32") {
        // In a folder named with a bell, and with a trust list named with an ESC sequence, the whole refusal prints each
        // name quoted with its control escaped: the folder, the command that sets it up, and the comparison's line.
        const ringing = join(dirname(crate), "ring\u0007ing");
        await cp(crate, ringing, { recursive: true });
        const controlled = await tool(env, "trust", ["--crate", ringing, "--expect", join(ringing, "trusted\u001b[2J.txt")]);
        assert.equal(controlled.code, 1, controlled.out);
        assert.match(controlled.out, /NOT SET UP "[^"]*ring\\u0007ing": package increment .* Run pdd-kit tool verus scaffold --crate "[^"]*ring\\u0007ing[^"]*", which sets it up/);
        assert.match(controlled.out, /\ntrust account: DIFFERS from "[^"]*trusted\\u001b\[2J\.txt"\n?$/);
        assert.doesNotMatch(controlled.out, /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
    }
    assert.deepEqual((await calls()).filter(call => call.startsWith("cargo verus")), [], "Verus never ran");
});

test("an account of a crate in a folder whose name holds a control character prints that folder quoted, in each command it ran too", { skip: process.platform === "win32" ? "a name with a control character is a POSIX name" : false }, async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    const ringing = join(dirname(crate), "ring\u0007ing");
    await cp(crate, ringing, { recursive: true });
    const run = await tool(env, "trust", ["--crate", ringing]);
    // The account builds in its own private folder, so the crate's folder is in where each command ran.
    assert.match(run.out, /^\$ cargo verus verify --target-dir .* \(in "[^"]*ring\\u0007ing"\)$/m, run.out);
    assert.doesNotMatch(run.out, /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
});

test("trust-gate.mjs verus --help or -h alone prints how to call it on stdout and exits 0; with anything else it is a mistake that exits 2, never a pass; neither runs anything", async t => {
    const { crate, env, calls } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("lemmas-and-io.vir") }] }]);
    await commitGate(crate);
    const usage = "usage: node .github/pdd-kit/trust-gate.mjs verus [--crate <dir>] [--files <file,...>] [--expect <trusted.txt>]\n";
    for (const args of [["--help"], ["-h"]]) {
        const run = await script(crate, args, env);
        assert.deepEqual(run, { code: 0, out: usage, err: "" }, args.join(" "));
    }
    for (const [args, word] of [[["--crate", crate, "--help"], "--help"], [["--crate", "-h"], "-h"], [["--files", "-h"], "-h"]] as const) {
        const run = await script(crate, [...args], env);
        assert.deepEqual(run, { code: 2, out: "", err: `trust-gate.mjs verus: ${word} asks for the usage alone: give it by itself, never in a call that checks something.\n${usage}` }, args.join(" "));
    }
    assert.deepEqual(await calls(), [], "nothing ran");
});

// The resolution check's own run, Verus with --no-cheating (checkResolutions): on a crate whose log reads one
// assume(has_resolved(…)) as Verus's own resolution inference, and which the account justifies, that run counts only
// when it ran to its end (cutShort) and its log is the crate's form for form (logDrift). Each variant takes one of those
// away, and must leave the account unjustified by exactly one problem, the resolution assume left unchecked.
test("evidence ablation, the resolution check: its --no-cheating run cut short each way, or its VIR log drifted, leaves the account unjustified by one problem, where it was justified whole", async t => {
    const { crate, env } = await fakeProject(t, [{ name: "increment", targets: [{ kind: "lib", name: "increment", log: vir("resolution.vir") }] }]);
    await writeFile(join(crate, "src", "io.rs"), [
        "use vstd::prelude::*;", "", "verus! {", "", "// TRUSTED: reads standard input, which no proof models.", "#[verifier::external_body]", "pub fn read_input() -> u64 { 0 }", "",
        "pub mod lemmas {", "    use vstd::prelude::*;", "", "", "    // TRUSTED: the lemma the input's bound rests on, stated by the reader's documentation.", "    #[verifier::external_body]", "    pub proof fn read_input() {}", "}", "", "} // verus!", "",
    ].join("\n"));
    await mkdir(join(crate, "spots"));
    await writeFile(join(crate, "spots", "increment.rs"), ["use vstd::prelude::*;", "", "verus! {", "", "/// pdd_spot: three goes to four.", "fn spot_increment_three() {}", "", "} // verus!", ""].join("\n"));
    const noCheating = (argv: readonly string[]) => argv.includes("--no-cheating");
    const logOf = (argv: readonly string[]) => join(argv[argv.indexOf("--log-dir") + 1]!, "crate.vir");
    // Each check is known by its arguments, but for its log's folder, a new one each run.
    const runKey = (argv: readonly string[]) => argv.map((arg, at) => argv[at - 1] === "--log-dir" || argv[at - 1] === "--target-dir" ? "<folder>" : arg).join(" ");
    const checks: string[] = [];
    const baseline = await withVariables(env, () => trustAccount(crate, undefined, async (argv, options) => {
        if (noCheating(argv)) checks.push(runKey(argv));
        return await spawnCommand(argv, options);
    }, verusRelease));
    assert.equal(baseline.matches, true, baseline.lines.join("\n"));
    assert.equal(checks.length, 2, `the account checks the resolution assume once in each run that reads it, the library's and its test build's: ${checks.join("; ")}`);
    type Ablation = { name: string; shows: RegExp; change: (result: CommandResult, argv: readonly string[]) => Promise<CommandResult> | CommandResult };
    const unchecked = (why: string) => new RegExp(`^UNCHECKED RESOLUTION increment --lib(?: --profile test)?: .*${why}`, "m");
    const ablations: Ablation[] = [
        { name: "it couldn't be run", shows: unchecked("it couldn't be run: spawn cargo ENOENT"), change: result => ({ ...result, error: "spawn cargo ENOENT" }) },
        { name: "it was stopped at its deadline", shows: unchecked("it was stopped at its deadline before it ran to its end"), change: result => ({ ...result, timed_out: true }) },
        { name: "a signal stopped it", shows: unchecked("it was stopped by a signal before it ran to its end"), change: result => ({ ...result, exit_code: null }) },
        { name: "the runner cut its output short", shows: unchecked("the runner cut its output short"), change: result => ({ ...result, stderr_truncated: true }) },
        { name: "it exited 101 with no closing count", shows: unchecked("it exited 101 without the compiler's count"), change: result => ({ ...result, exit_code: 101 }) },
        { name: "it exited 101 with a closing count of more errors than it printed", shows: unchecked("it exited 101 without the compiler's count"), change: result => ({ ...result, exit_code: 101, stderr: `${result.stderr}error: could not compile \`increment\` (lib) due to 2 previous errors\n` }) },
        // Four differences at most: the numbers of forms, then the first three forms, each one place off.
        { name: "its VIR log lost a form", shows: unchecked("its log isn't the crate's, .*: it holds 9 forms, and the crate's 10; function increment::io::lemmas::read_input differs; function increment::increment_spec::increment differs; function increment::increment_spec::twice differs; so whether"), change: async (result, argv) => {
            const text = await readFile(logOf(argv), "utf8");
            await writeFile(logOf(argv), text.slice(text.indexOf("\n(@ \"src/../spec/increment.rs:6:1") + 1));
            return result;
        } },
        { name: "a form of its VIR log changed", shows: unchecked("its log isn't the crate's, so it may have been cut short or checked other code than Verus verified: function increment::[a-z_:]+ differs; so whether"), change: async (result, argv) => {
            await writeFile(logOf(argv), (await readFile(logOf(argv), "utf8")).replace("(IntRange U 64)", "(IntRange U 32)"));
            return result;
        } },
    ];
    // On Windows each account also reads its folders' access lists through PowerShell, which is slow there: one variant
    // of each outcome, a run cut short and a drifted log.
    for (const [at, check] of checks.entries()) {
        for (const ablation of process.platform === "win32" ? [ablations[at === 0 ? 2 : 6]!] : ablations) {
            let applied = 0;
            const ablated = await withVariables(env, () => trustAccount(crate, undefined, async (argv, options) => {
                const result = await spawnCommand(argv, options);
                if (!noCheating(argv) || runKey(argv) !== check) return result;
                applied++;
                return await ablation.change(result, argv);
            }, verusRelease));
            const name = `${check}: ${ablation.name}`;
            assert.equal(applied, 1, name);
            assert.equal(ablated.matches, false, `${name}: ${ablated.lines.join("\n")}`);
            assert.match(ablated.lines.join("\n"), ablation.shows, name);
            assert.equal(ablated.lines.at(-1), "trust account: 1 problem(s): read the lines above", `${name}: ${ablated.lines.join("\n")}`);
        }
    }
});
