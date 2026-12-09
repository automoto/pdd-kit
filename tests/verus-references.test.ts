import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ownTargetDir } from "./support/cargo-target.ts";
import { ownCopy, snapshot } from "./support/crate-copy.ts";
import { skillsRoot } from "./support/skills.ts";

const verusReference = (file: string) => readFile(join(skillsRoot, "core", "verus", "references", file), "utf8");

/** The Rust blocks under the async reference's "## Example" heading, in order. */
async function exampleBlocks(): Promise<string[]> {
  const reference = await verusReference("async.md");
  const example = reference.slice(reference.indexOf("\n## Example"));
  return [...example.matchAll(/```rust\n([\s\S]*?)```/g)].map(match => match[1]!);
}

/** Runs the Verus at PDD_VERUS_BIN on one library file and returns its exit code and output. */
async function verify(source: string): Promise<{ status: number | null; output: string }> {
  const dir = await mkdtemp(join(tmpdir(), "pdd-verus-async-"));
  try {
    const file = join(dir, "example.rs");
    await writeFile(file, source);
    const result = spawnSync(process.env.PDD_VERUS_BIN!, ["--crate-type", "lib", file], { encoding: "utf8", timeout: 120_000, env: process.env });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  } finally { await rm(dir, { recursive: true, force: true }); }
}

test("the async reference shows three examples, one for each way to wrap an async call", async () => {
  const blocks = await exampleBlocks();
  assert.equal(blocks.length, 3);
  assert.match(blocks[0]!, /#\[verifier::external_body\]\npub async fn pause\(ms: u64\)/);
  assert.match(blocks[0]!, /pause\(1\)\.await;/, "a verified async fn awaits the wrapper inside a loop");
  assert.match(blocks[1]!, /assume_specification\[ tokio::time::sleep \]/);
  assert.match(blocks[1]!, /#\[verifier::external_type_specification\]/);
  assert.match(blocks[2]!, /#\[verifier\(external_fn_specification\)\]\nasync fn negate_bool_requires_ensures/);
});

// Opt-in: set PDD_VERUS_BIN to an installed Verus release.
// The verifier is the authority on async, not the guide, so the reference's examples are run, not just read.
test("real Verus verifies the async reference's examples, and rejects a false postcondition on the async fn it checks in place", { skip: !process.env.PDD_VERUS_BIN }, async t => {
  await ownTargetDir(t, "verus-async-reference");
  const [wrapped, , specified] = await exampleBlocks();
  // A standalone run has no tokio, so the wrapper's trusted body, which Verus never checks, is a stub here; its contract and the verified caller are the reference's text.
  const stubbed = wrapped!.replace("tokio::time::sleep(std::time::Duration::from_millis(ms)).await;", "let _ = ms;");
  assert.notEqual(stubbed, wrapped, "the stub replaced the tokio call");
  for (const [name, source] of [["wrapper and verified async fn", stubbed], ["external_fn_specification on an async fn", specified!]] as const) {
    const result = await verify(source);
    assert.equal(result.status, 0, `${name}: ${result.output}`);
    assert.match(result.output, /verification results:: \d+ verified, 0 errors/, name);
  }
  const wrong = await verify(stubbed.replace("        r == 0,", "        r == 1,"));
  assert.notEqual(wrong.status, 0, "countdown is checked in place, so a false ensures fails");
  assert.match(wrong.output, /postcondition not satisfied|verification results:: \d+ verified, [1-9]\d* error/);
});

/** The Rust blocks of the entrypoints reference, in order: a route handler, then a UI component. */
async function entrypointBlocks(): Promise<string[]> {
  const reference = await verusReference("entrypoints.md");
  return [...reference.matchAll(/```rust\n([\s\S]*?)```/g)].map(match => match[1]!);
}

test("the entrypoints reference verifies a route handler and a UI component as themselves, with the framework calls as trusted pieces", async () => {
  const [handler, component] = await entrypointBlocks();
  assert.match(handler!, /pub async fn delete_note\(state: State<Db>, path: Path<String>, claims: Claims\) -> \(r: Result<StatusCode, AppError>\)\n    ensures/, "the handler itself, async, with a contract");
  assert.match(handler!, /#\[verifier::external_body\]\npub async fn db_delete/, "the database call is the trusted piece");
  assert.match(handler!, /match db_delete\(&db, &id, Ghost\(claims\.role@\)\)\.await \{/, "the handler awaits it inside verus!");
  assert.match(handler!, /requires\n        caller_role@ == "admin"@,/, "the database is called only for an admin, which Verus checks at the call");
  assert.match(handler!, /pub fn no_content\(\) -> \(s: StatusCode\)\n    ensures\n        status\(s\) == 204,/, "every trusted piece has a contract");
  assert.match(handler!, /#\[derive\(Clone\)\]\npub struct Db/, "axum's state must be Clone");
  assert.match(component!, /#\[cfg_attr\(not\(verus_keep_ghost\), component\)\]\npub fn UnreadBadge\(count: u32\) -> \(v: AnyView\)\n    ensures/, "the component itself, with a concrete return type");
  assert.match(component!, /#\[verifier::external_body\]\npub fn render_badge/, "rendering is the trusted piece");
  for (const block of [handler!, component!]) assert.ok(block.indexOf("verus! {") < block.lastIndexOf("} // verus!"), "inside verus!");
});

// Opt-in: set PDD_VERUS_CRATE_EXAMPLES to a folder holding two cargo-verus crates, axum_probe (depending on axum 0.8)
// and leptos_probe (on leptos 0.8 with csr), with cargo-verus on PATH. The examples need their frameworks, which a
// standalone `verus` run doesn't have, so they run as crates.
/** The host's own use of each example, outside verus!, as the reference describes it: axum's router and Leptos's view. */
const hostUse: Readonly<Record<string, string>> = {
  axum_probe: `
mod host {
    use super::*;
    impl<S: Send + Sync> axum::extract::FromRequestParts<S> for Claims {
        type Rejection = StatusCode;
        async fn from_request_parts(_: &mut axum::http::request::Parts, _: &S) -> Result<Self, Self::Rejection> { Ok(Claims { role: String::new() }) }
    }
    impl axum::response::IntoResponse for AppError {
        fn into_response(self) -> axum::response::Response { StatusCode::FORBIDDEN.into_response() }
    }
    pub fn router() -> axum::Router {
        axum::Router::new().route("/api/notes/{id}", axum::routing::delete(delete_note)).with_state(Db { rows: 0 })
    }
}
`,
  leptos_probe: `
#[cfg(not(verus_keep_ghost))]
pub fn app() -> impl IntoView {
    view! { <UnreadBadge count=3/> }
}
`,
};

const cargo = (dir: string, ...args: string[]) => {
  const result = spawnSync("cargo", args, { cwd: dir, encoding: "utf8", timeout: 1_700_000, env: process.env });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

test("real Verus verifies the entrypoints reference's handler and component in crates that have axum and leptos, the host's own use of each compiles, and a run again verifies again", { skip: !process.env.PDD_VERUS_CRATE_EXAMPLES, timeout: 1_800_000 }, async t => {
  await ownTargetDir(t, "verus-entrypoints-reference");
  const examples = process.env.PDD_VERUS_CRATE_EXAMPLES!;
  const before = await snapshot(examples);
  const crates = await ownCopy(examples, "verus-entrypoints-reference", cleanup => t.after(cleanup));
  const [handler, component] = await entrypointBlocks();
  for (const [crate, source] of [["axum_probe", handler!], ["leptos_probe", component!]] as const) {
    const dir = join(crates, crate);
    await writeFile(join(dir, "src", "lib.rs"), `${source}${hostUse[crate]}`);
    for (const round of [1, 2]) {
      // Cargo would find the crate fresh and verify nothing, so each round cleans the crate itself (not its dependencies) first.
      assert.equal(cargo(dir, "clean", "-p", crate).status, 0, `${crate}: cargo clean`);
      const verified = cargo(dir, "verus", "verify");
      assert.equal(verified.status, 0, `${crate} round ${round}: ${verified.output}`);
      assert.match(verified.output, /verification results:: [1-9]\d* verified, 0 errors/, `${crate} round ${round}`);
    }
    const built = cargo(dir, "check");
    assert.equal(built.status, 0, `${crate}: the host's use compiles: ${built.output}`);
  }
  // The handler's contract is checked, not assumed: a role check that lets a guest through fails.
  const dir = join(crates, "axum_probe");
  await writeFile(join(dir, "src", "lib.rs"), handler!.replace('if claims.role.as_str() != "admin" {', 'if claims.role.as_str() == "guest" {'));
  cargo(dir, "clean", "-p", "axum_probe");
  const broken = cargo(dir, "verus", "verify");
  assert.notEqual(broken.status, 0);
  assert.match(broken.output, /postcondition not satisfied|precondition not satisfied/);
  assert.deepEqual(await snapshot(examples), before, "the crates in PDD_VERUS_CRATE_EXAMPLES are unchanged");
});

test("the crate examples run on a copy: a run that fails after writing leaves the caller's crates as they were, and its copy is removed", async () => {
  const caller = await mkdtemp(join(tmpdir(), "pdd-kit-caller-crates-"));
  try {
    await mkdir(join(caller, "axum_probe", "src"), { recursive: true });
    await writeFile(join(caller, "axum_probe", "src", "lib.rs"), "// the caller's own handler\n");
    await mkdir(join(caller, "axum_probe", "target", "debug"), { recursive: true });
    await writeFile(join(caller, "axum_probe", "target", "debug", "libaxum_probe.rlib"), "build output");
    const before = await snapshot(caller);
    const cleanups: (() => Promise<void>)[] = [];
    let copy = "";
    await assert.rejects(async () => {
      copy = await ownCopy(caller, "crate-copy-check", cleanup => cleanups.push(cleanup));
      await writeFile(join(copy, "axum_probe", "src", "lib.rs"), "// a handler that lets a guest through\n");
      throw new Error("verification failed");
    }, /verification failed/);
    assert.notEqual(copy, caller);
    assert.equal(await readFile(join(copy, "axum_probe", "src", "lib.rs"), "utf8"), "// a handler that lets a guest through\n");
    await assert.rejects(access(join(copy, "axum_probe", "target")), { code: "ENOENT" }, "Cargo's build output is not copied");
    for (const cleanup of cleanups) await cleanup();
    assert.deepEqual(await snapshot(caller), before, "the caller's crates are unchanged");
    assert.equal(await readFile(join(caller, "axum_probe", "target", "debug", "libaxum_probe.rlib"), "utf8"), "build output");
    await assert.rejects(access(copy), { code: "ENOENT" }, "the copy is removed");
  } finally {
    await rm(caller, { recursive: true, force: true });
  }
});

test("a copy that would hold a symbolic link is refused before anything is written, so a link can't lead a write back to the caller", async () => {
  const outside = await mkdtemp(join(tmpdir(), "pdd-kit-outside-"));
  try {
    await writeFile(join(outside, "lib.rs"), "// a file outside the crates\n");
    await mkdir(join(outside, "src"));
    await writeFile(join(outside, "src", "lib.rs"), "// a folder outside the crates\n");
    for (const [kind, link] of [
      ["file", (caller: string) => symlink(join(outside, "lib.rs"), join(caller, "axum_probe", "src", "lib.rs"))],
      ["folder", (caller: string) => symlink(join(outside, "src"), join(caller, "leptos_probe", "src"), "dir")],
    ] as const) {
      const caller = await mkdtemp(join(tmpdir(), "pdd-kit-caller-crates-"));
      try {
        await mkdir(join(caller, "axum_probe", "src"), { recursive: true });
        await mkdir(join(caller, "leptos_probe"), { recursive: true });
        await link(caller);
        const before = { caller: await snapshot(caller), outside: await snapshot(outside) };
        const cleanups: (() => Promise<void>)[] = [];
        await assert.rejects(ownCopy(caller, "crate-copy-link", cleanup => cleanups.push(cleanup)), /holds symbolic links/, `a ${kind} link is refused`);
        for (const cleanup of cleanups) await cleanup();
        assert.deepEqual({ caller: await snapshot(caller), outside: await snapshot(outside) }, before, `a ${kind} link: nothing it reaches changed`);
      } finally {
        await rm(caller, { recursive: true, force: true });
      }
    }
  } finally {
    await rm(outside, { recursive: true, force: true });
  }
});
