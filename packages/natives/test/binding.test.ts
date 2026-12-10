import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";

import { needsNativeAddon } from "../../../tests/support/native-addon.ts";
import { bindingLoads, ensureNativeModule, loadNativeBinding, missingModuleMessage, platformName } from "../binding.mjs";

const scratch = mkdtempSync(join(tmpdir(), "pdd-kit-natives-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

let folders = 0;
/** A folder standing in for packages/natives: a loader that loads or throws, and optionally the crate's Cargo.toml and a build script. */
function nativesFolder({ loads, crate = false, build }: { loads: boolean; crate?: boolean; build?: string }): string {
  const directory = join(scratch, `checkout-${folders++}`, "packages", "natives");
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "index.js"), loads ? "export const astGrep = () => {};\n" : "throw new Error('Cannot find native binding.');\n");
  if (crate) writeFileSync(join(directory, "Cargo.toml"), "[package]\nname = \"stand-in\"\n");
  if (build !== undefined) writeFileSync(join(directory, "package.json"), JSON.stringify({ name: "stand-in", private: true, scripts: { build } }));
  return directory;
}

function ensure(directory: string, env: NodeJS.ProcessEnv = {}) {
  let written = "";
  let exitCode: number | undefined;
  ensureNativeModule({ directory, env, write: text => void (written += text), exit: code => void (exitCode = code) });
  return { written, exitCode };
}

describe("the native module in this checkout", () => {
  test("loads and searches code structurally", { skip: needsNativeAddon }, async () => {
    const file = join(scratch, "add.rs");
    writeFileSync(file, "pub fn add(a: u32, b: u32) -> u32 { a + b }\nfn helper() {}\n");
    const native = await loadNativeBinding();
    const result = await native.astGrep({ patterns: ["pub fn $NAME($$$) -> $RET { $$$ }"], paths: [file] });
    assert.equal(result.totalMatches, 1);
    assert.deepEqual(result.matches[0]?.metaVariables, { NAME: "add", RET: "u32" });
  });
});

describe("missingModuleMessage", () => {
  test("tells a checkout to build, with the folder to build in, and never to reinstall", () => {
    const directory = nativesFolder({ loads: false, crate: true });
    const [what, fix] = missingModuleMessage({ platform: "linux-x64-gnu", directory }).split("\n");
    assert.equal(what, "PDD Kit can't load its native module for linux-x64-gnu: this checkout has no build this host can load.");
    assert.equal(fix, `Build it in the PDD Kit checkout: cd ${JSON.stringify(join(directory, "..", ".."))} && npm run build:native (it needs Rust, from https://rustup.rs, and a C compiler).`);
  });

  test("tells an install without the Rust sources which platform package is missing", () => {
    const message = missingModuleMessage({ platform: "linux-arm64-musl", directory: nativesFolder({ loads: false }) });
    assert.match(message, /@githubnext\/pdd-kit-natives-linux-arm64-musl, the optional dependency that carries it for linux-arm64-musl, isn't installed/);
    assert.match(message, /--include=optional/);
  });

  test("tells a release installed on another platform which build it has, and to run the installer again", () => {
    const directory = nativesFolder({ loads: false });
    writeFileSync(join(directory, "pdd-kit-natives.darwin-arm64.node"), "");
    const [what, fix] = missingModuleMessage({ platform: "linux-x64-gnu", directory }).split("\n");
    assert.equal(what, "This PDD Kit was built for darwin-arm64, not for linux-x64-gnu.");
    assert.equal(fix, "Run PDD Kit's installer again: it downloads the release built for this computer.");
  });

  test("says a release's own build didn't load on its platform, why, and where to report it, never to install Rust", () => {
    const directory = nativesFolder({ loads: false });
    writeFileSync(join(directory, "pdd-kit-natives.linux-x64-gnu.node"), "");
    const message = missingModuleMessage({ platform: "linux-x64-gnu", directory, failure: new Error("GLIBC_2.38 not found") });
    assert.equal(
      message,
      [
        "PDD Kit can't load its native module for linux-x64-gnu.",
        "Load errors: GLIBC_2.38 not found",
        "Run PDD Kit's installer again. If the module still doesn't load, report it at https://github.com/githubnext/pdd-kit/issues with this message and the output of pdd-kit setup --dry-run.",
      ].join("\n"),
    );
  });

  test("points a host no release covers at a checkout build, as CONTRIBUTING.md describes", () => {
    const message = missingModuleMessage({ platform: "freebsd-x64", directory: nativesFolder({ loads: false }) });
    assert.match(message, /no prebuilt native module for freebsd-x64/);
    assert.ok(message.includes("as https://github.com/githubnext/pdd-kit/blob/main/CONTRIBUTING.md says"), message);
    assert.doesNotMatch(message, /--include=optional/);
  });

  test("quotes napi-rs's load failure without its reinstall advice or Node's require stacks", () => {
    const napi = new Error("Cannot find native binding. npm has a bug related to optional dependencies (https://github.com/npm/cli/issues/4828). Please try `npm i` again after removing both package-lock.json and node_modules directory.");
    napi.cause = new Error("Cannot find module './pdd-kit-natives.linux-x64-gnu.node'\nRequire stack:\n- /work/pdd-kit/packages/natives/index.js");
    const message = missingModuleMessage({ platform: "linux-x64-gnu", directory: nativesFolder({ loads: false, crate: true }), failure: napi });
    assert.match(message, /^Load errors: Cannot find native binding\. <- Cannot find module '\.\/pdd-kit-natives\.linux-x64-gnu\.node'$/m);
    assert.doesNotMatch(message, /package-lock\.json|node_modules|npm\/cli\/issues|Require stack/);
  });
});

describe("platformName", () => {
  test("names each host the way napi-rs names its builds and packages", () => {
    assert.equal(platformName({ platform: "linux", arch: "x64", musl: false }), "linux-x64-gnu");
    assert.equal(platformName({ platform: "linux", arch: "arm64", musl: true }), "linux-arm64-musl");
    assert.equal(platformName({ platform: "darwin", arch: "arm64", musl: false }), "darwin-arm64");
    assert.equal(platformName({ platform: "win32", arch: "x64", musl: false }), "win32-x64-msvc");
  });
});

describe("bindingLoads", () => {
  test("is whether the loader imports, not whether a file is there", () => {
    assert.equal(bindingLoads(nativesFolder({ loads: true })), true);
    assert.equal(bindingLoads(nativesFolder({ loads: false })), false);
  });
});

describe("ensureNativeModule", () => {
  test("leaves a module that loads alone", () => {
    assert.deepEqual(ensure(nativesFolder({ loads: true })), { written: "PDD Kit's native module loads.\n", exitCode: undefined });
  });

  test("builds a checkout's module once when none loads, and reports it built", () => {
    const directory = nativesFolder({ loads: false, crate: true, build: "node -e \"require('fs').writeFileSync('index.js', 'export const astGrep = () => {};')\"" });
    const { written, exitCode } = ensure(directory);
    assert.equal(exitCode, undefined);
    assert.match(written, /^Building PDD Kit's native module, once/);
    assert.match(written, /PDD Kit's native module is built\.\n$/);
    assert.equal(bindingLoads(directory), true);
  });

  test("fails with the build's own error and the command to rerun when the build fails", () => {
    const directory = nativesFolder({ loads: false, crate: true, build: "node -e \"console.error('error[E0425]: cannot find value'); process.exit(101)\"" });
    const { written, exitCode } = ensure(directory);
    assert.equal(exitCode, 1);
    assert.match(written, /couldn't build its native module \(exit 101\):/);
    assert.match(written, /error\[E0425\]: cannot find value/);
    assert.match(written, /npm run build:native\n$/);
  });

  test("fails without building when there are no Rust sources to build", () => {
    const { written, exitCode } = ensure(nativesFolder({ loads: false }));
    assert.equal(exitCode, 1);
    assert.doesNotMatch(written, /Building/);
    assert.match(written, /isn't installed|no prebuilt native module/);
  });

  test("says what to do even when the loader ends its process without an error, with what it printed as the load error", () => {
    const directory = nativesFolder({ loads: false });
    writeFileSync(join(directory, "index.js"), "process.stderr.write('segfault in dlopen\\n'); process.exit(139);\n");
    writeFileSync(join(directory, `pdd-kit-natives.${platformName()}.node`), "");
    const { written, exitCode } = ensure(directory);
    assert.equal(exitCode, 1);
    assert.equal(
      written,
      `PDD Kit can't load its native module for ${platformName()}.\nLoad errors: segfault in dlopen\nRun PDD Kit's installer again. If the module still doesn't load, report it at https://github.com/githubnext/pdd-kit/issues with this message and the output of pdd-kit setup --dry-run.\n`,
    );
  });

  test("names the loader's own error when a release's build doesn't load, and never Rust", () => {
    const directory = nativesFolder({ loads: false });
    writeFileSync(join(directory, `pdd-kit-natives.${platformName()}.node`), "");
    const { written, exitCode } = ensure(directory);
    assert.equal(exitCode, 1);
    assert.match(written, new RegExp(`^PDD Kit can't load its native module for ${platformName()}\\.\nLoad errors: Cannot find native binding\\.\nRun PDD Kit's installer again\\.`));
    assert.doesNotMatch(written, /Rust|rustup|C compiler/);
  });

  test("does nothing when PDD_KIT_SKIP_NATIVE_BUILD is set", () => {
    const { written, exitCode } = ensure(nativesFolder({ loads: false, crate: true, build: "exit 1" }), { PDD_KIT_SKIP_NATIVE_BUILD: "1" });
    assert.equal(exitCode, undefined);
    assert.match(written, /leaving the native module alone/);
  });
});
