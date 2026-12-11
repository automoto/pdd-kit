import { temporary, withVariables } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmod, cp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { existsSync, realpathSync } from "node:fs";
import { delimiter, dirname, join, parse, relative, sep } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { itemMarkPlaces, refutedItems, spawnCommand, trustAccount, type RunCommand } from "../src/backends/verus/account.ts";
import { justifiedLine } from "../src/trust/ledger.ts";
import { erasedPass, expandedItems, expansionDifferences, firstPass, ghostNames, implsIn, implTrait, implTraitWritten, placesOf, withoutGenerics } from "../src/backends/verus/expand.ts";
import { itemHeads } from "../src/backends/verus/expand-rules.ts";
import { buildOnlyAttributes, buildOnlyModules, justify, linkingAttributes, listedBuildOnlyAttributes, listedBuildOnlyModules, readSource, resolveFile, traitImpls, unmatchedLinking } from "../src/backends/verus/justify.ts";
import { verusRelease } from "../src/backends/verus/release.ts";
import { maskRust } from "../src/backends/verus/rusttext.ts";
import { UsageError } from "../src/backends/tool-help.ts";
import { manifestInPlace, rootWithSpecModule, scaffoldCrate } from "../src/backends/verus/scaffold.ts";
import { commandCrate, crateFolder } from "../src/backends/verus/support.ts";
import { trustItems } from "../src/backends/verus/trust.ts";
import { ghostPaths, readImplNames, readVirLog, rustName, type RustName, type VirFunction, type VirLog, type VirPathText } from "../src/backends/verus/vir.ts";
import { runProcess } from "../src/workflows/lib/processes.ts";
import { fakeVerus } from "./support/fake-verus.ts";
import { writeStandIn } from "./support/stand-in.ts";
import { needsNativeAddon } from "./support/native-addon.ts";
import { assertLinearTime } from "./support/linear-time.ts";
import { ownTargetDir } from "./support/cargo-target.ts";
import { implTable, tableMacros, tablePreamble } from "./support/verus-impl-table.ts";
import { otherSpellings } from "./support/spellings.ts";

const execFileAsync = promisify(execFile);
const signal = () => new AbortController().signal;
const vstd = "vstd = \"=0.0.0-2026-11-29-0413\"";
/** The reviewer's probes of #1020: small crates that break the trust account a way the pinned Verus accepts. */
const probes = fileURLToPath(new URL("./fixtures/verus-probes/", import.meta.url));
const probeMacros = fileURLToPath(new URL("./fixtures/verus-macros/", import.meta.url));

test("Rust is lexed as rustc lexes it: a raw string or a char holding comment openers hides nothing, block comments nest, and a lifetime isn't a char", () => {
    const text = [
        "const _A: &str = r#\" \" /* \"#;",
        "#[cfg(not(verus_keep_ghost))]",
        "pub fn hidden() {}",
        "const _B: &str = r#\" */ \" \"#;",
        "/* outer /* inner */ still a comment */ fn after<'a>(x: &'a u8) -> char { '\"' }",
    ].join("\n");
    const { code, comments } = maskRust(text);
    assert.match(code, /#\[cfg\(not\(verus_keep_ghost\)\)\]\npub fn hidden\(\) \{\}/, "the attribute between the raw strings is code");
    assert.deepEqual(comments.map(comment => comment.text), ["/* outer /* inner */ still a comment */"]);
    assert.match(code, /fn after<'a>\(x: &'a u8\) -> char \{ {5}\}/, "the char literal is masked, the lifetimes are code");
});

test("the verifier's expansion must hold the build's items: an item compiled out under the verifier, or compiled only for it, is a difference; ghost items, ghost uses, Verus's attributes and an empty spec module aren't", () => {
    const plain = [
        "#![feature(prelude_import)]",
        "extern crate std;",
        "use vstd::prelude::*;",
        "pub fn inc(x: u64) -> u64 { x + 1 }",
        "pub fn shipped() -> u64 { 999 }",
        "pub mod logic { pub fn pay() -> u64 { 999 } }",
        "impl Drop for Bomb { fn drop(&mut self) { } }",
    ].join("\n");
    const verifier = [
        "#![feature(prelude_import)]",
        "#![register_tool(verus)]",
        "extern crate std;",
        "use vstd::prelude::*;",
        "use crate::verus_specs::status;",
        "mod verus_specs {",
        "    use vstd::prelude::*;",
        "    #[verus::internal(proof)]",
        "    pub fn lemma() {}",
        "    const _: () = ();",
        "}",
        "#[verus::internal(verus_macro)]",
        "pub fn inc(x: u64) -> u64 { x + 1 }",
        "#[verus::internal(spec)]",
        "pub fn twice(x: u64) -> u64 { x }",
        "pub mod logic { pub fn pay() -> u64 { 0 } }",
        "impl Drop for Bomb { fn drop(&mut self) {} }",
        "use fake::compute;",
    ].join("\n");
    const differences = expansionDifferences(expandedItems(plain), expandedItems(verifier), "probe");
    assert.deepEqual(differences.map(line => line.replace(/ {2}\(.*$/, "")), [
        "COMPILED ONLY FOR THE VERIFIER probe::logic: pub fn pay() -> u64 {0}",
        "COMPILED OUT UNDER THE VERIFIER probe::logic: pub fn pay() -> u64 {999}",
        "COMPILED ONLY FOR THE VERIFIER probe: use fake::compute;",
        "COMPILED OUT UNDER THE VERIFIER probe: pub fn shipped() -> u64 {999}",
    ], "a path swap, a use that shadows the build's name, and a function the verifier never sees");
    const runs = expansionDifferences(expandedItems(""), expandedItems("mod verus_specs { pub fn runs() -> u64 { 1 } }"));
    assert.match(runs.join(), /RUNS IN THE SPEC MODULE crate::verus_specs: pub fn runs\(\) -> u64 \{1\}/);
    const asyncSpec = "mod verus_specs {\n    #[verifier::external_fn_specification]\n    pub async fn negate_requires_ensures(b: bool) -> bool { crate::flip::negate(b).await }\n}";
    assert.deepEqual(expansionDifferences(expandedItems(""), expandedItems(asyncSpec)), [], "an async fn's external_fn_specification, as Verus's erased pass prints it, is a spec, never code that runs");
    assert.equal(erasedPass(`#![feature(prelude_import)]\nfn a() { ::vstd::prelude::requires([true]); }\n#![feature(prelude_import)]\nfn a() {}\n`), "#![feature(prelude_import)]\nfn a() {}\n", "Verus's last pass is the one with the ghost code erased");
    assert.equal(erasedPass("#![feature(prelude_import)]\nfn a() { ::vstd::prelude::ensures(|r| [true]); }\n"), undefined, "a pass that still holds ghost code isn't taken for the erased one");
});

test("Verus's erased pass and a plain build agree on everyday verus! code: an impl or a trait is read item by item with its ghost items left out, and a private proof fn the erased pass leaves as an unmarked stub is ghost when the first pass marks it", () => {
    const plain = [
        "#![feature(prelude_import)]",
        "use vstd::prelude::*;",
        "pub struct MyState { pub x: u64, }",
        "impl MyState {}",
        "pub struct Shell { pub v: u64, }",
        "impl Shell {",
        "    pub fn get(&self) -> u64 { self.v }",
        "}",
        "pub trait Counter {",
        "    fn get(&self) -> u64;",
        "}",
        "impl vstd::predicate::Predicate<u64> for MyState {}",
        "pub mod inner { pub fn f() -> u64 { 1 } }",
        "pub fn double(x: u64) -> u64 { x + x }",
    ].join("\n");
    const first = [
        "#![feature(prelude_import)]",
        "pub mod inner {",
        "    #[verus::internal(verus_macro)]",
        "    #[verus::internal(proof)]",
        "    fn nested_lemma() {}",
        "}",
        "#[verus::internal(verus_macro)]",
        "#[verus::internal(proof)]",
        "fn private_lemma(x: nat) { ::vstd::prelude::ensures([true]); }",
        "pub fn double(x: u64) -> u64 { x + x }",
    ].join("\n");
    const erased = [
        "#![feature(prelude_import)]",
        "use vstd::prelude::*;",
        "#[verus::internal(verus_macro)]",
        "pub struct MyState { pub x: u64, }",
        "#[verus::internal(verus_macro)]",
        "impl MyState {",
        "    #[verus::internal(open)]",
        "    #[verus::internal(spec)]",
        "    pub fn inv(&self) -> bool { { ::core::panicking::panic(\"explicit panic\") } }",
        "    #[verus::internal(proof)]",
        "    pub fn lemma_inv(&self) { { ::core::panicking::panic(\"explicit panic\") } }",
        "}",
        "#[verus::internal(verus_macro)]",
        "pub struct Shell { pub v: u64, }",
        "#[verus::internal(verus_macro)]",
        "impl Shell {",
        "    #[verus::internal(open)]",
        "    #[verus::internal(spec)]",
        "    pub fn val(&self) -> int { { ::core::panicking::panic(\"explicit panic\") } }",
        "    pub fn get(&self) -> u64 { self.v }",
        "}",
        "#[verus::internal(verus_macro)]",
        "pub trait Counter {",
        "    #[verus::internal(spec)]",
        "    fn count(&self) -> nat;",
        "    fn get(&self) -> u64;",
        "}",
        "impl vstd::predicate::Predicate<u64> for MyState {",
        "    #[verus::internal(spec)]",
        "    fn predicate(&self, v: u64) -> bool { { ::core::panicking::panic(\"explicit panic\") } }",
        "}",
        "pub mod inner {",
        "    #[allow(unused_imports)]",
        "    fn nested_lemma() { ::core::panicking::panic(\"not implemented\") }",
        "    pub fn f() -> u64 { 1 }",
        "}",
        "#[allow(unused_imports)]",
        "fn private_lemma() { ::core::panicking::panic(\"not implemented\") }",
        "pub fn double(x: u64) -> u64 { x + x }",
    ].join("\n");
    const names = ghostNames(expandedItems(first));
    assert.deepEqual([...names].sort(), ["::inner::nested_lemma", "::private_lemma"]);
    assert.deepEqual(expansionDifferences(expandedItems(plain), expandedItems(erased, undefined, undefined, undefined, { ghostNames: names }), "probe"), []);
    assert.deepEqual(expansionDifferences(expandedItems(plain), expandedItems(erased), "probe").map(line => line.replace(/ {2}\(.*$/, "")), [
        "COMPILED ONLY FOR THE VERIFIER probe::inner: #[allow(unused_imports)] fn nested_lemma() {::core::panicking::panic(\"not implemented\")}",
        "COMPILED ONLY FOR THE VERIFIER probe: #[allow(unused_imports)] fn private_lemma() {::core::panicking::panic(\"not implemented\")}",
    ], "a stub no earlier pass marks ghost is a function only the verifier compiles");
    const exec = erased.replace("pub fn get(&self) -> u64 { self.v }", "pub fn get(&self) -> u64 { 0 }");
    assert.deepEqual(expansionDifferences(expandedItems(plain), expandedItems(exec, undefined, undefined, undefined, { ghostNames: names }), "probe").map(line => line.replace(/ {2}\(.*$/, "")), [
        "COMPILED ONLY FOR THE VERIFIER probe: impl Shell { pub fn get(&self) -> u64 {0} }",
        "COMPILED OUT UNDER THE VERIFIER probe: impl Shell { pub fn get(&self) -> u64 {self.v} }",
    ], "a method that runs differently inside an impl with ghost methods is still a difference");
    // A state machine's macro writes a stub the build compiles as it is and the verifier reads as a spec.
    const stub = "impl Instance {\n    pub fn id(&self) -> InstanceId { ::core::panicking::panic(\"not implemented\") }\n}\n";
    assert.deepEqual(expansionDifferences(expandedItems(stub), expandedItems(stub.replace("    pub fn id", "    #[verifier::spec]\n    pub fn id"))), [], "a member the build has that the verifier reads as ghost is the same member");
    assert.deepEqual(expansionDifferences(expandedItems(stub.replace("}\n}", "}\n    pub fn evil(&self) -> u64 { 999 }\n}")), expandedItems(stub), "probe").map(line => line.replace(/ {2}\(.*$/, "")), ["COMPILED OUT UNDER THE VERIFIER probe: impl Instance { pub fn evil(&self) -> u64 {999} }"], "a member only the build has is a difference");
    assert.equal(firstPass(`#![feature(prelude_import)]\nfn a() {}\n#![feature(prelude_import)]\nfn b() {}\n`), "#![feature(prelude_import)]\nfn a() {}\n");
    assert.equal(withoutGenerics("impl<T: Foo<Bar<u8>>> S<T> where T: Fn() -> u8"), "impl S where T: Fn() -> u8", "nested generics, with the arrow of a return type kept");
    const libraryThenBinary = "#![feature(prelude_import)]\nmod lib1 {}\n#![feature(prelude_import)]\nmod lib2 {}\n#![feature(prelude_import)]\nfn bin1() {}\n#![feature(prelude_import)]\nfn bin2() {}\n";
    assert.equal(firstPass(libraryThenBinary), "#![feature(prelude_import)]\nfn bin1() {}\n", "a binary's run prints its library's passes first");
    assert.equal(erasedPass(libraryThenBinary), "#![feature(prelude_import)]\nfn bin2() {}\n");
});

test("a verifier-only use passes only when every name it imports is, by its full path in Verus's log, a spec or proof function at which a plain build finds nothing else: a function that runs, a type, a trait, a rename and a glob each fail, the reviewer's vstd import of an exec function among them, and a verified dependency's spec fn passes", () => {
    const ghost = new Set(["probe::specs::inv", "probe::specs::lemma_inv", "probe::handlers::local_spec", "dep::store::cart_inv", "vstd::arithmetic::power2::pow2"].map(rustName));
    // A plain build, asked, finds nothing at any of them, and `::vstd` is vstd itself.
    const scope = { crate: "probe", ghost, resolving: new Set<RustName>(), trusted: new Set(["vstd"]) };
    const base = "use vstd::prelude::*;\nmod real { pub fn compute() -> u64 { 999 } }\nuse real::*;\npub mod handlers { pub fn f() {} }\n";
    const differences = (extra: string, inHandlers = "") => expansionDifferences(expandedItems(base), expandedItems(`${base}${extra}`.replace("pub mod handlers { pub fn f() {} }", `pub mod handlers { pub fn f() {} ${inHandlers} }`)), "probe", true, scope).map(line => line.replace(/ {2}\(.*$/, ""));
    assert.deepEqual(differences("use crate::specs::{inv, lemma_inv};\nuse dep::store::cart_inv;\nuse ::vstd::arithmetic::power2::pow2;\n"), [], "spec and proof functions of the crate, of a verified dependency and of vstd");
    assert.deepEqual(differences("", "use self::local_spec; use super::specs::inv;"), [], "self:: and super:: are read from the module the use is in");
    assert.deepEqual(differences("use crate::real::compute;\nuse dep::store::Cart;\nuse dep::store::CartView;\nuse crate::specs::{inv, compute_exec};\n"), [
        "COMPILED ONLY FOR THE VERIFIER probe: use crate::real::compute;",
        "COMPILED ONLY FOR THE VERIFIER probe: use dep::store::Cart;",
        "COMPILED ONLY FOR THE VERIFIER probe: use dep::store::CartView;",
        "COMPILED ONLY FOR THE VERIFIER probe: use crate::specs::{inv, compute_exec};",
    ], "a function that runs, a type, a trait, or a tree with one of them in it");
    assert.deepEqual(differences("use crate::specs::inv as compute;\nuse crate::specs::*;\nuse vstd::bytes::u64_from_le_bytes as compute;\nuse vstd::bytes::u64_from_le_bytes;\n"), [
        "COMPILED ONLY FOR THE VERIFIER probe: use crate::specs::inv as compute;",
        "COMPILED ONLY FOR THE VERIFIER probe: use crate::specs::*;",
        "COMPILED ONLY FOR THE VERIFIER probe: use vstd::bytes::u64_from_le_bytes as compute;",
        "COMPILED ONLY FOR THE VERIFIER probe: use vstd::bytes::u64_from_le_bytes;",
    ], "a rename or a glob could stand for anything, and vstd's u64_from_le_bytes runs");
    assert.deepEqual(differences("use crate::verus_specs::*;\nuse crate::verus_specs::status;\nuse crate::verus_specs::status as other;\n"), ["COMPILED ONLY FOR THE VERIFIER probe: use crate::verus_specs::status as other;"], "the spec module holds only ghost items, so any use of it but a rename is the verifier's alone");
    assert.deepEqual(differences("#[allow(unused_imports)]\nuse ::vstd::prelude::*;\n#[allow(unused_imports)]\nuse crate::specs::inv;\n"), [], "an allow lint on the use changes nothing it imports");
    assert.deepEqual(expansionDifferences(expandedItems(base), expandedItems(`${base}use crate::specs::inv;\n`), "probe").map(line => line.replace(/ {2}\(.*$/, "")), ["COMPILED ONLY FOR THE VERIFIER probe: use crate::specs::inv;"], "with no log to read, nothing but the prelude and the spec module");
    // A use brings in every item at its path: a type alias, a const, a module or a macro beside the spec function, none of
    // them in Verus's log, is found there by a plain build.
    const imported = new Set<RustName>();
    expansionDifferences(expandedItems(base), expandedItems(`${base}use crate::specs::inv;\nuse dep::store::cart_inv;\n`), "probe", true, { crate: "probe", ghost, imported });
    assert.deepEqual([...imported].sort(), ["dep::store::cart_inv", "probe::dep::store::cart_inv", "probe::specs::inv"], "the full paths the plain build is asked about, where a bare path may start at the module or at a crate");
    const found = (resolving: string[]) => expansionDifferences(expandedItems(base), expandedItems(`${base}use crate::specs::inv;\nuse dep::store::cart_inv;\n`), "probe", true, { crate: "probe", ghost, resolving: new Set(resolving.map(rustName)) }).map(line => line.replace(/ {2}\(.*$/, ""));
    assert.deepEqual(found(["probe::specs::inv", "dep::store::cart_inv"]), [
        "COMPILED ONLY FOR THE VERIFIER probe: use crate::specs::inv;",
        "COMPILED ONLY FOR THE VERIFIER probe: use dep::store::cart_inv;",
    ], "a plain build finds something at the crate's path, or at a dependency's");
    assert.match(expansionDifferences(expandedItems(base), expandedItems(`${base}use crate::specs::inv;\n`), "probe", true, { crate: "probe", ghost, resolving: new Set([rustName("probe::specs::inv")]) })[0]!, /a plain build finds something at crate::specs::inv too/);
    assert.deepEqual(expansionDifferences(expandedItems(base), expandedItems(`${base}use crate::specs::inv;\n`), "probe", true, { crate: "probe", ghost }).map(line => line.replace(/ {2}\(.*$/, "")), ["COMPILED ONLY FOR THE VERIFIER probe: use crate::specs::inv;"], "unasked, a plain build may find something there");
});

test("a path is a ghost item's for a verifier-only use only when every item Verus's log holds there is ghost: an exec function, a type, a trait with a method that runs, or a function or type Verus ignores at a ghost trait's or spec function's path takes it out", () => {
    const fn = (path: string, mode: string) => ({ path, mode }) as unknown as VirFunction;
    const log = {
        functions: [
            fn("probe::donor::Shadow::s", "Spec"), fn("probe::donor::Shadow", "Exec"),
            fn("probe::donor::T", "Spec"), fn("probe::donor::T::get", "Exec"),
            fn("probe::donor::Typed", "Spec"), fn("probe::donor::Ignored", "Proof"), fn("probe::donor::IgnoredType", "Spec"),
            fn("probe::donor::Clean::s", "Spec"), fn("probe::donor::lemma", "Proof"),
        ],
        datatypes: [{ path: "probe::donor::Typed" }],
        externalFns: ["probe::donor::Ignored"],
        externalTypes: ["probe::donor::IgnoredType"],
        traits: new Set(["probe::donor::Shadow", "probe::donor::T", "probe::donor::Clean"]),
    } as unknown as VirLog;
    assert.deepEqual([...ghostPaths(log)].sort(), ["probe::donor::Clean", "probe::donor::Clean::s", "probe::donor::Shadow::s", "probe::donor::lemma"]);
});

test("a verifier-only use may import a trait whose every method Verus's log has is a spec or proof function, as vstd's FutureAdditionalSpecFns, and not one with a method that runs", () => {
    const fn = (path: string, mode: string) => ({ path, mode }) as unknown as VirFunction;
    const log = {
        functions: [fn("vstd::future::FutureAdditionalSpecFns::view", "Spec"), fn("vstd::future::FutureAdditionalSpecFns::awaited", "Spec"), fn("probe::store::Mixed::size", "Spec"), fn("probe::store::Mixed::compute", "Exec")],
        traits: new Set(["vstd::future::FutureAdditionalSpecFns", "probe::store::Mixed", "probe::store::Empty"]),
        datatypes: [], externalFns: [], externalTypes: [],
    } as unknown as VirLog;
    const ghost = ghostPaths(log);
    assert.ok(ghost.has(rustName("vstd::future::FutureAdditionalSpecFns")));
    assert.ok(!ghost.has(rustName("probe::store::Mixed")), "a trait with a method that runs");
    assert.ok(!ghost.has(rustName("probe::store::Empty")), "a trait the log shows no method of says nothing about what it holds");
    const base = "use vstd::prelude::*;\n";
    assert.deepEqual(expansionDifferences(expandedItems(base), expandedItems(`${base}use vstd::future::FutureAdditionalSpecFns;\nuse crate::store::Mixed;\n`), "probe", true, { crate: "probe", ghost, resolving: new Set<RustName>() }).map(line => line.replace(/ {2}\(.*$/, "")), [
        "COMPILED ONLY FOR THE VERIFIER probe: use crate::store::Mixed;",
    ]);
});

test("a module only the build compiles is unverified code verified code can't reach, listed under its TRUSTED comment, as long as it stays out of every name and trait verified code uses: any trait impl in it, wherever written, a linking attribute, a glob import or a rename of it, or an item the verifier compiles in its place fails", async t => {
    const glue = "pub mod routes { use axum::Router; pub fn create_router() -> Router { Router::new() } struct Local; }\n";
    const base = "use vstd::prelude::*;\npub fn handler() -> u64 { 1 }\n";
    const listed = () => ({ modules: new Map([["routes", 1]]), uses: [] });
    const differences = (plain: string, verifier = base, buildOnly: ReturnType<typeof listed> | null = listed()) => expansionDifferences(expandedItems(plain), expandedItems(verifier), "probe", true, undefined, undefined, buildOnly ?? undefined).map(line => line.replace(/ {2}\(.*$/, ""));
    assert.deepEqual(differences(`${base}${glue}`), [], "router glue, with a type of its own and no trait impl");
    assert.deepEqual(differences(`${base}${glue.replace("struct Local;", "struct Local; impl Clone for Local { fn clone(&self) -> Self { Local } }")}`), ["BUILD-ONLY MODULE probe::routes: impl Clone for Local implements a trait, which reaches past the module"], "a trait impl even for the module's own type");
    assert.deepEqual(differences(`${base}${glue}`, base, null), ["COMPILED OUT UNDER THE VERIFIER probe: mod routes"], "with no TRUSTED comment it is code compiled out under the verifier");
    assert.deepEqual(differences(`${base}${glue.replace("struct Local;", "struct Local; impl Drop for crate::Bomb { fn drop(&mut self) {} }")}`), ["BUILD-ONLY MODULE probe::routes: impl Drop for crate::Bomb implements a trait, which reaches past the module"]);
    assert.deepEqual(differences(`${base}${glue.replace("struct Local;", "struct Local; pub fn hide() { impl Drop for crate::Bomb { fn drop(&mut self) {} } }")}`), ["BUILD-ONLY MODULE probe::routes: impl Drop for crate::Bomb implements a trait, which reaches past the module"], "an impl in a function's body applies all the same");
    assert.deepEqual(differences(`${base}${glue.replace("struct Local;", "struct Local; const _: () = { impl Default for Shared { fn default() -> Self { Shared } } };")}`), ["BUILD-ONLY MODULE probe::routes: impl Default for Shared implements a trait, which reaches past the module"], "and so does one in a const block, as a derive's");
    assert.deepEqual(differences(`${base}${glue.replace("struct Local;", "struct Local; #[no_mangle] pub extern \"C\" fn handler_symbol() {}")}`), ["BUILD-ONLY MODULE probe::routes: #[no_mangle] pub extern \"C\" fn handler_symbol() {} carries an attribute that links or installs it outside Rust's names"]);
    assert.deepEqual(differences(`${base}${glue.replace("struct Local;", "struct Local; #[unsafe(export_name = \"malloc\")] pub extern \"C\" fn grab() {}")}`).length, 1);
    assert.deepEqual(differences(`${base}${glue}use crate::routes::*;\n`), ["COMPILED OUT UNDER THE VERIFIER probe: use crate::routes::*;", "BUILD-ONLY MODULE probe::routes: use crate::routes::*; glob-imports or renames it"]);
    assert.deepEqual(differences(`${base}${glue}pub mod other { use crate::routes as r; }\n`, `${base}pub mod other { }\n`), ["COMPILED OUT UNDER THE VERIFIER probe::other: use crate::routes as r;", "BUILD-ONLY MODULE probe::routes: use crate::routes as r; glob-imports or renames it"]);
    assert.deepEqual(differences(`${base}${glue}`, `${base}pub fn routes() -> u64 { 0 }\n`), ["COMPILED ONLY FOR THE VERIFIER probe: pub fn routes() -> u64 {0}", "BUILD-ONLY MODULE probe::routes: the verifier compiles another item named routes in its place"], "a module whose name the verifier gives to something else is a swap, not build-only code");

    const dir = temporary("pdd-kit-build-only-mod-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    await writeFile(join(dir, "lib.rs"), [
        "pub mod handlers;",
        "// TRUSTED: compiled only for the build because the pinned Verus stops with an internal error on axum's Send bound over a verified async handler.",
        "#[cfg(not(verus_keep_ghost))]",
        "pub mod routes;",
        "",
        "#[cfg(not(verus_keep_ghost))]",
        "mod bare;",
        "",
    ].join("\n"));
    const source = await readSource(join(dir, "lib.rs"));
    assert.deepEqual(buildOnlyModules(source), [{ name: "routes", line: 4 }, { name: "bare", line: 7 }]);
    assert.deepEqual([...listedBuildOnlyModules([source])], [["routes", 1]], "only a module under a TRUSTED comment is listed");
    const result = justify([], [source], dir, dir);
    assert.match(result.lines.join("\n"), /^justified {2}unverified build-only code: mod routes, which only the build compiles {2}lib\.rs:4 /m);
    assert.match(result.lines.join("\n"), /^MISSING {4}unverified build-only code: mod bare, which only the build compiles {2}lib\.rs:7 /m);
});

test("every impl of a build's expansion is found wherever it is written, a function's body, a const block or a module inside a block, never in a macro_rules! pattern, with the modules around it and whether it sits directly in one", () => {
    const text = [
        "#![feature(prelude_import)]",
        "#[doc = \"marked\"] unsafe impl Send for Top {}",
        "pub mod outer { pub mod inner { impl<T: Fn() -> u8> Clone for Wrap<T> where T: Copy { fn clone(&self) -> Self { loop {} } } } }",
        "fn hide() { use std::process::Termination as T; impl T for Exit { fn report(self) -> std::process::ExitCode { loop {} } } }",
        "const _: () = { impl Default for Shared { fn default() -> Self { Shared } } };",
        "fn block() { mod decoy { impl Drop for Bomb { fn drop(&mut self) {} } } }",
        "macro_rules! mk { ($t:ty) => { impl Drop for $t { fn drop(&mut self) {} } }; }",
        "impl Inherent { fn f(&self) -> impl Iterator<Item = u8> { std::iter::empty() } }",
        "fn takes(x: impl Clone) {}",
    ].join("\n");
    const found = implsIn(text).map(impl => ({ modules: impl.modules.join("::"), direct: impl.direct, head: impl.head, trait: implTrait(impl.head) }));
    assert.deepEqual(found, [
        { modules: "", direct: true, head: "unsafe impl Send for Top", trait: { unsafe: true, trait: "Send", self: "Top" } },
        { modules: "outer::inner", direct: true, head: "impl<T: Fn() -> u8> Clone for Wrap<T> where T: Copy", trait: { unsafe: false, trait: "Clone", self: "Wrap" } },
        { modules: "", direct: false, head: "impl T for Exit", trait: { unsafe: false, trait: "T", self: "Exit" } },
        { modules: "", direct: false, head: "impl Default for Shared", trait: { unsafe: false, trait: "Default", self: "Shared" } },
        { modules: "", direct: false, head: "impl Drop for Bomb", trait: { unsafe: false, trait: "Drop", self: "Bomb" } },
        { modules: "", direct: true, head: "impl Inherent", trait: undefined },
    ], "an impl in a type's place (a return type, an argument) isn't one");
    assert.match(implsIn(text)[0]!.attributes, /#\[doc = "marked"\]/, "the attributes written before it, literals as written");
});

// The account reads sources and expansions a project writes, so no text may make it take time that grows faster than
// the text: each pass it makes over masked code (the item scanner, the impl finder, where each sits, the impl heads, the
// expanded items) and its reading of a source's trait impls, on a run of 100,000 adversarial pieces, takes time that
// grows linearly from a run of 1,000 (see assertLinearTime).
test("the trust account's passes over a project's text take time that grows linearly with it, on runs of `  extern\"\"`, `pub(`, `::a` paths, `impl` heads, `#[` attributes and items after `//!` comments", async t => {
    const dir = temporary("pdd-kit-linear-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const pieces: Record<string, string> = {
        extern: "  extern\"\"",
        visibility: "pub(",
        paths: "::a",
        impls: "impl A for B {}\n",
        attributes: "#[derive(Clone)] ",
        qualifiers: "pub unsafe extern \"C\" ",
        moduleDocs: "//! d\nfn f() {}\n",
    };
    /** The account's passes over `count` of `piece`, read from a source file first. */
    const passes = async (name: string, piece: string, count: number) => {
        const text = piece.repeat(count);
        const file = join(dir, `${name}-${count}.rs`);
        await writeFile(file, text);
        const source = await readSource(file);
        return () => {
            const heads = itemHeads(source.code);
            const impls = implsIn(text, maskRust(text));
            placesOf(source.code, [...heads, ...impls.map(impl => impl.at)]);
            for (const impl of impls) implTraitWritten(impl.head);
            traitImpls(source);
            itemMarkPlaces(source);
            expandedItems(text);
        };
    };
    const [small, large] = [1_000, 100_000];
    for (const [name, piece] of Object.entries(pieces)) {
        const longest = assertLinearTime(name, { size: `${small} pieces`, run: await passes(name, piece, small) }, { size: `${large} pieces`, run: await passes(name, piece, large) }, large / small);
        assert.ok(longest < 10_000, `${name}: ${longest.toFixed(1)} ms at ${large} pieces`);
    }
});

test("each item's marker goes after the item before it and after its module's own doc comments (`//!`, `/*!`), which rustc reads only before the module's first item, and before the item's own attributes and `///` docs", async t => {
    const dir = temporary("pdd-kit-item-marks-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    /** `text` with `<M>` where each item's marker goes. */
    const marked = async (text: string) => {
        const file = join(dir, "lib.rs");
        await writeFile(file, text);
        let out = text;
        for (const { insert } of itemMarkPlaces(await readSource(file)).sort((a, b) => b.insert - a.insert)) out = `${out.slice(0, insert)}<M>${out.slice(insert)}`;
        return out;
    };
    assert.equal(await marked("//! a\n/*! b */\n//! c\npub mod shop;\n"), "//! a\n/*! b */\n//! c<M>\npub mod shop;\n");
    assert.equal(await marked("#![allow(dead_code)]\n//! a\nfn f() {}\n"), "#![allow(dead_code)]\n//! a<M>\nfn f() {}\n", "after inner attributes too");
    assert.equal(await marked("//! crate\nmod m {\n    //! m\n    fn f() {}\n}\n"), "//! crate<M>\nmod m {\n    //! m<M>\n    fn f() {}\n}\n", "an inline module's own");
    assert.equal(await marked("//! crate\nmod m {\n    fn f() {}\n}\n"), "//! crate<M>\nmod m {<M>\n    fn f() {}\n}\n", "never an outer module's past the inline module's brace");
    assert.equal(await marked("fn f() {}\n/// g\n#[inline]\nfn g() {}\n"), "<M>fn f() {}<M>\n/// g\n#[inline]\nfn g() {}\n", "an item's own attributes and docs follow its marker");
    assert.equal(await marked("//! a\r\nfn f() {}\r\n"), "//! a\r<M>\nfn f() {}\r\n", "a CRLF comment ends at its line feed, so the marker's own line break follows it");
});

test("an attribute the build alone applies, #[cfg_attr(not(verus_keep_ghost), <attr>)] on an item inside verus!, is an assumption whose TRUSTED comment must name the attribute; a list of them, the inverse cfg, or one outside verus! is none", async t => {
    const dir = temporary("pdd-kit-build-only-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "lib.rs");
    await writeFile(file, [
        "use vstd::prelude::*;",
        "#[cfg_attr(not(verus_keep_ghost), component)]",
        "pub fn Outside() {}",
        "verus! {",
        "// TRUSTED: leptos::component writes the props struct; the body is what Verus proves.",
        "#[cfg_attr(not(verus_keep_ghost), leptos::component)]",
        "pub fn Named(count: u32) -> u32 { count }",
        "",
        "// TRUSTED: the framework's macro.",
        "#[cfg_attr(not(verus_keep_ghost), component)]",
        "pub fn Unnamed(count: u32) -> u32 { count }",
        "",
        "#[cfg_attr(not(verus_keep_ghost), component)]",
        "pub fn Bare(count: u32) -> u32 { count }",
        "",
        "#[cfg_attr(not(verus_keep_ghost), component, inline)]",
        "pub fn Two(count: u32) -> u32 { count }",
        "",
        "#[cfg_attr(verus_keep_ghost, component)]",
        "pub fn Inverse(count: u32) -> u32 { count }",
        "",
        "// TRUSTED: cfg trims the build.",
        "#[cfg_attr(not(verus_keep_ghost), cfg(false))]",
        "pub fn Gone(count: u32) -> u32 { count }",
        "",
        "// TRUSTED: test.",
        "#[cfg_attr(not(verus_keep_ghost), ::core::prelude::v1::test)]",
        "pub fn Tested(count: u32) -> u32 { count }",
        "",
        "// TRUSTED: derive",
        "#[cfg_attr(not(verus_keep_ghost), core::prelude::v1::derive(Debug))]",
        "pub struct Logged { pub id: u64 }",
        "",
        "pub fn Statement(count: u32) -> u32 {",
        "    // TRUSTED: component wraps the statement.",
        "    #[cfg_attr(not(verus_keep_ghost), component)]",
        "    return 0;",
        "}",
        "",
        "// TRUSTED: serde's Deserialize and Serialize derives read and write the wire format; Verus proves about the fields.",
        "#[cfg_attr(not(verus_keep_ghost), derive(Deserialize, serde::Serialize))]",
        "pub struct Wire { pub id: u64 }",
        "",
        "// TRUSTED: serde reads it.",
        "#[cfg_attr(not(verus_keep_ghost), derive(Deserialize))]",
        "pub struct Half { pub id: u64 }",
        "} // verus!",
        "",
    ].join("\n"));
    const source = await readSource(file);
    assert.deepEqual(buildOnlyAttributes(source).map(found => [found.attribute, found.names, found.item, found.line, found.refused !== undefined]), [
        ["leptos::component", ["component"], "Named", 7, false], ["component", ["component"], "Unnamed", 11, false], ["component", ["component"], "Bare", 14, false],
        ["component, inline", ["component"], "Two", 17, true], ["cfg(false)", ["cfg"], "Gone", 24, true],
        ["::core::prelude::v1::test", ["test"], "Tested", 28, true], ["core::prelude::v1::derive(Debug)", ["Debug"], "Logged", 32, false], ["component", ["component"], "?", 36, true],
        ["derive(Deserialize, serde::Serialize)", ["Deserialize", "Serialize"], "Wire", 42, false], ["derive(Deserialize)", ["Deserialize"], "Half", 46, false],
    ], "inside verus! only: the inverse cfg and one outside verus! stay differences between the expansions");
    assert.deepEqual(listedBuildOnlyAttributes([source]).map(found => found.item), ["Named", "Wire"], "only a TRUSTED comment that names the attribute, or each trait a derive writes, lists it, and never a refused one");
    const result = justify([], [source], dir, dir);
    const text = result.lines.join("\n");
    assert.match(text, /^justified {2}the build applies #\[leptos::component\] to Named, which Verus doesn't see {2}lib\.rs:7 /m);
    assert.match(text, /^MISSING {4}the build applies #\[component\] to Unnamed, which Verus doesn't see {2}lib\.rs:11 {2}\(the TRUSTED comment above it doesn't name component, what it takes on trust\)/m);
    assert.match(text, /^justified {2}the build applies #\[derive\(Deserialize, serde::Serialize\)\] to Wire, which Verus doesn't see {2}lib\.rs:42 /m);
    assert.match(text, /^MISSING {4}the build applies #\[derive\(Deserialize\)\] to Half, which Verus doesn't see {2}lib\.rs:46 {2}\(the TRUSTED comment above it doesn't name Deserialize/m, "a derive's comment names each trait it writes");
    assert.match(text, /^MISSING {4}the build applies #\[component\] to Bare, which Verus doesn't see {2}lib\.rs:14 {2}\(no "\/\/ TRUSTED: <why>"/m);
    assert.match(text, /^REFUSED {4}#\[cfg_attr\(not\(verus_keep_ghost\), component, inline\)\] {2}lib\.rs:17 {2}\(it names more than one attribute/m);
    assert.match(text, /^REFUSED {4}#\[cfg_attr\(not\(verus_keep_ghost\), cfg\(false\)\)\] {2}lib\.rs:24 {2}\(#\[cfg\] is rustc's own attribute, not a framework's macro/m, "a built-in cfg would drop the item from the build alone");
    assert.match(text, /^REFUSED {4}#\[cfg_attr\(not\(verus_keep_ghost\), component\)\] {2}lib\.rs:36 {2}\(it isn't on an item/m, "one on a statement could change what a verified body does");
    assert.match(text, /^REFUSED {4}#\[cfg_attr\(not\(verus_keep_ghost\), ::core::prelude::v1::test\)\] {2}lib\.rs:28 {2}\(#\[test\] is rustc's own attribute/m, "a built-in attribute written by its prelude path is the same one");
    assert.match(text, /^MISSING {4}the build applies #\[core::prelude::v1::derive\(Debug\)\] to Logged, which Verus doesn't see {2}lib\.rs:32 {2}\(the TRUSTED comment above it doesn't name Debug/m, "so is a derive");
    assert.equal(result.missing, 8);
});

test("rustc reads a raw identifier as its plain name, so r#path, r#cfg and a raw prelude path are refused as rustc's own attributes, and a raw derive or macro is named plainly", async t => {
    const dir = temporary("pdd-kit-build-only-raw-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "lib.rs");
    await writeFile(file, [
        "use vstd::prelude::*;",
        "verus! {",
        "// TRUSTED: r",
        "#[cfg_attr(not(verus_keep_ghost), r#path = \"m/other.rs\")]",
        "mod m;",
        "",
        "// TRUSTED: r",
        "#[cfg_attr(not(verus_keep_ghost), r#cfg(test))]",
        "pub fn Dropped(count: u32) -> u32 { count }",
        "",
        "// TRUSTED: r test",
        "#[cfg_attr(not(verus_keep_ghost), ::r#core::prelude::v1::r#test)]",
        "pub fn Tested(count: u32) -> u32 { count }",
        "",
        "// TRUSTED: r cfg",
        "#[cfg_attr(not(verus_keep_ghost), core :: prelude :: rust_2021 :: r#cfg(any()))]",
        "pub fn Gone(count: u32) -> u32 { count }",
        "",
        "// TRUSTED: the framework's component macro writes the props struct.",
        "#[cfg_attr(not(verus_keep_ghost), leptos::r#component)]",
        "pub fn Named(count: u32) -> u32 { count }",
        "",
        "// TRUSTED: serde's Deserialize reads the wire format.",
        "#[cfg_attr(not(verus_keep_ghost), derive(serde::r#Deserialize))]",
        "pub struct Wire { pub id: u64 }",
        "} // verus!",
        "",
    ].join("\n"));
    const source = await readSource(file);
    assert.deepEqual(buildOnlyAttributes(source).map(found => [found.names, found.item, found.refused?.replace(/ is rustc's own attribute.*$/, "") ?? null]), [
        [["path"], "m", "#[path]"], [["cfg"], "Dropped", "#[cfg]"], [["test"], "Tested", "#[test]"], [["cfg"], "Gone", "#[cfg]"],
        [["component"], "Named", null], [["Deserialize"], "Wire", null],
    ], "a raw path names the attribute it reads as, so a built-in one stays refused whatever TRUSTED comment it has");
    assert.deepEqual(listedBuildOnlyAttributes([source]).map(found => found.item), ["Named", "Wire"], "only the framework's macro and the derive are taken on trust");
});

test("every attribute check reads raw identifiers by their plain names: a raw cfg_attr or cfg of the build alone, a raw verifier::external, and a hand-written automatically_derived, raw or through cfg_attr", async t => {
    const dir = temporary("pdd-kit-raw-checks-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "lib.rs");
    await writeFile(file, [
        "use vstd::prelude::*;",
        "verus! {",
        "// TRUSTED: the framework's component macro writes the props struct.",
        "#[r#cfg_attr(r#not(r#verus_keep_ghost), leptos::component)]",
        "pub fn Named(count: u32) -> u32 { count }",
        "",
        "#[r#verifier::r#external]",
        "impl Clone for Wire { fn clone(&self) -> Wire { Wire } }",
        "pub struct Wire;",
        "} // verus!",
        "",
        "#[r#cfg(not(verus_keep_ghost))]",
        "mod glue;",
        "",
        "#[r#automatically_derived]",
        "impl Copy for Wire {}",
        "#[cfg_attr(all(), automatically_derived)]",
        "impl PartialEq for Wire { fn eq(&self, _: &Wire) -> bool { true } }",
        "",
    ].join("\n"));
    const source = await readSource(file);
    assert.deepEqual(buildOnlyAttributes(source).map(found => [found.attribute, found.names, found.item, found.refused ?? null]), [["leptos::component", ["component"], "Named", null]]);
    assert.deepEqual(buildOnlyModules(source), [{ name: "glue", line: 13 }]);
    assert.deepEqual(traitImpls(source).map(impl => [impl.trait, impl.outside]), [["Clone", true], ["Copy", true], ["PartialEq", true]], "an impl under #[r#verifier::r#external] is one Verus skips");
    const lines = justify([], [source], dir, dir).lines.join("\n");
    assert.match(lines, /^HAND-WRITTEN #\[automatically_derived\] {2}lib\.rs:15/m);
    assert.match(lines, /^HAND-WRITTEN #\[automatically_derived\] {2}lib\.rs:17/m);
});

test("an attribute links or installs its item wherever a linking attribute's name stands in it as a whole word, or when its name can't be read: written raw, spaced, inside unsafe(…), through cfg_attr, inside its item, or a macro's #[$attr]; a longer name, or one in a string, is none", async t => {
    const dir = temporary("pdd-kit-linking-raw-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "lib.rs");
    await writeFile(file, [
        "#[r#no_mangle]",
        "pub extern \"C\" fn raw() {}",
        "#[r#cfg_attr(all(), no_mangle)]",
        "pub extern \"C\" fn through_cfg_attr() {}",
        "#[unsafe(r#export_name = \"symbol\")]",
        "pub extern \"C\" fn wrapped() {}",
        "# [ used ]",
        "static KEPT: u8 = 0;",
        "#[allow(unused_variables, clippy::used_underscore_binding)]",
        "#[doc = \"no_mangle costs $5\"]",
        "pub fn plain() {}",
        "pub extern \"C\" fn inside() {",
        "    # ! [no_mangle]",
        "}",
        "macro_rules! forward { ($a:meta) => { #[$a] pub extern \"C\" fn forwarded() {} } }",
        "forward!(no_mangle);",
        "macro_rules! later { ($a:meta) => { #[cfg_attr(all(), $a)] pub extern \"C\" fn later() {} } }",
        "later!(no_mangle);",
        "",
    ].join("\n"));
    const source = await readSource(file);
    assert.deepEqual(linkingAttributes(source).map(found => [found.name, found.how, found.line]), [
        ["no_mangle", "applied", 2], ["no_mangle", "conditional", 4], ["export_name", "applied", 6], ["used", "applied", 8],
        ["no_mangle", "applied", 14], ["$a", "unread", 15], ["cfg_attr(all(), $a)", "unread", 17],
    ]);
    const result = justify([], [source], dir, dir);
    assert.equal(result.missing, 7, "each needs its TRUSTED comment");
    assert.match(result.lines.join("\n"), /^MISSING {4}#\[no_mangle\] on the item here, which links or installs it outside Rust's names.* {2}lib\.rs:4 /m);
    assert.match(result.lines.join("\n"), /^MISSING {4}#\[\$a\] on the item here, whose name pdd-kit can't read.* {2}lib\.rs:15 /m);
});

// Verus's multi-trigger, `#![trigger a[i], b[j]]` right after a quantifier's binders inside verus!, is no attribute rustc
// reads: Verus reads its terms as the quantifier's own expressions, so it links and installs nothing, and the account
// reports nothing for it. The same text anywhere else, in an item's body or outside verus!, is still unreadable.
test("Verus's trigger for a quantifier, #![trigger es[i], es[j]] after its binders inside verus!, links nothing; the same text in an item's body or outside verus! is still unread", async () => {
    const dir = temporary("pdd-kit-linking-trigger-");
    const file = join(dir, "lib.rs");
    await writeFile(file, [
        "use vstd::prelude::*;",
        "verus! {",
        "pub open spec fn ordered(es: Seq<int>) -> bool {",
        "    forall|i: int, j: int| #![trigger es[i], es[j]] 0 <= i < j < es.len() ==> es[i] <= es[j]",
        "}",
        "pub open spec fn spaced(v: Seq<int>) -> bool {",
        "    exists|k: int, l: int| /* both */ # ! [ trigger v[k], v@[l] ] 0 <= k < l < v.len()",
        "}",
        "pub fn body() {",
        "    #![trigger no_mangle]",
        "}",
        "}",
        "pub fn outside() -> bool {",
        "    forall|i: int| #![trigger f(i)] true",
        "}",
        "",
    ].join("\n"));
    const source = await readSource(file);
    assert.deepEqual(linkingAttributes(source).map(found => [found.name, found.how, found.line]), [
        ["trigger no_mangle", "unread", 11], ["trigger f(i)", "unread", 14],
    ]);
    const lines = justify([], [source], dir, dir).lines.join("\n");
    assert.doesNotMatch(lines, /trigger (?:es|v)\[/, "a quantifier's trigger inside verus! is reported nowhere");
    assert.match(lines, /^MISSING {4}#\[trigger no_mangle\] on the item here, whose name pdd-kit can't read.* {2}lib\.rs:11 /m);
});

// Verus chains a quantifier's triggers, `#![trigger a[i]] #![trigger b[j]]`, each right after the one before. Each is the
// quantifier's trigger; anything else after one (a linking attribute, or text that isn't a trigger) is still read.
test("a quantifier's triggers chained after its binders inside verus! link nothing; a non-trigger after them, or a trigger chained after anything else, is still read", async () => {
    const dir = temporary("pdd-kit-linking-chained-trigger-");
    const file = join(dir, "lib.rs");
    await writeFile(file, [
        "use vstd::prelude::*;",
        "verus! {",
        "pub open spec fn both(a: Seq<int>, b: Seq<int>) -> bool {",
        "    forall|i: int, j: int| #![trigger a[i]] #![trigger b[j]] 0 <= i < a.len() && 0 <= j < b.len() ==> a[i] <= b[j]",
        "}",
        "pub open spec fn three(a: Seq<int>) -> bool {",
        "    forall|i: int, j: int, k: int| #![trigger a[i]] /* then */ #![trigger a[j]]",
        "        #![trigger a[k]] 0 <= i < j < k < a.len() ==> a[i] <= a[k]",
        "}",
        "pub open spec fn linked(a: Seq<int>) -> bool {",
        "    forall|i: int| #![trigger a[i]] #![no_mangle] true",
        "}",
        "pub fn body() {",
        "    #![allow(unused)] #![trigger b[j]]",
        "}",
        "}",
        "",
    ].join("\n"));
    const source = await readSource(file);
    assert.deepEqual(linkingAttributes(source).map(found => [found.name, found.how, found.line]), [
        ["no_mangle", "applied", 11], ["trigger b[j]", "unread", 15],
    ]);
    const lines = justify([], [source], dir, dir).lines.join("\n");
    assert.doesNotMatch(lines, /trigger a\[/, "a quantifier's chained triggers inside verus! are reported nowhere");
});

test("a glue binary's every linking attribute is matched with its own TRUSTED site by its name, its modules and its item, never a total: an unmatched one, one a cfg can leave out, and one on no item a module holds are each refused", async t => {
    const dir = temporary("pdd-kit-linking-sites-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const files: Record<string, string[]> = {
        "main.rs": [
            "mod ffi;",
            "// TRUSTED: the C runtime calls hook at start-up.",
            "#[no_mangle]",
            "pub extern \"C\" fn hook() {}",
            "#[cfg(any())]",
            "mod dead {",
            "    // TRUSTED: never built; it mustn't stand for anything the build holds.",
            "    #[no_mangle]",
            "    pub extern \"C\" fn decoy() {}",
            "}",
            "#[cfg(feature = \"c\")]",
            "mod optional {",
            "    // TRUSTED: built with the c feature only.",
            "    #[no_mangle]",
            "    pub extern \"C\" fn maybe() {}",
            "}",
            "#[cfg(not(verus_keep_ghost))]",
            "mod glue {",
            "    // TRUSTED: built only for the shipped binary.",
            "    #[r#no_mangle]",
            "    pub extern \"C\" fn shipped() {}",
            "}",
            "pub extern \"C\" fn inside() {",
            "    // TRUSTED: exported from inside its body.",
            "    #![no_mangle]",
            "}",
            "// TRUSTED: built only for the shipped binary, where its payload drops it.",
            "#[cfg_attr(not(verus_keep_ghost), cfg(any()))]",
            "#[no_mangle]",
            "pub extern \"C\" fn payload_dropped() {}",
            "#[path = \"elsewhere\"]",
            "mod routed {",
            "    mod inner;",
            "}",
            "macro_rules! declares { () => { mod declared; } }",
            "#[cfg(any())]",
            "pub mod public_dead {",
            "    // TRUSTED: never built, though the module is pub.",
            "    #[no_mangle]",
            "    pub extern \"C\" fn public_decoy() {}",
            "}",
            "#[path = \"elsewhere.rs\"]",
            "pub(crate) mod public_routed;",
            "#[cfg(any())]",
            "pub extern \"C\" fn dropped_inside() {",
            "    // TRUSTED: never built; its cfg sits before its pub.",
            "    #![no_mangle]",
            "}",
            "macro_rules! hooked {",
            "    () => {",
            "        // TRUSTED: a template; where and how often it is used isn't told.",
            "        #[no_mangle]",
            "        pub extern \"C\" fn from_macro() {}",
            "    };",
            "}",
            "",
        ],
        "public_routed.rs": ["// TRUSTED: rustc reads public_routed from elsewhere.rs, never this file.", "#[no_mangle]", "pub extern \"C\" fn public_routed_hook() {}", ""],
        "routed/inner.rs": ["// TRUSTED: rustc reads routed::inner from elsewhere/inner.rs, never this file.", "#[no_mangle]", "pub extern \"C\" fn routed_hook() {}", ""],
        "declared.rs": ["// TRUSTED: only a use of the macro would declare this module.", "#[no_mangle]", "pub extern \"C\" fn declared_hook() {}", ""],
        "ffi.rs": ["// TRUSTED: the C caller's entry.", "#[unsafe(export_name = \"entry\")]", "pub extern \"C\" fn entry() {}", ""],
        "stray.rs": ["// TRUSTED: no mod declares this file.", "#[no_mangle]", "pub extern \"C\" fn hook() {}", ""],
    };
    for (const [name, lines] of Object.entries(files)) {
        await mkdir(dirname(join(dir, name)), { recursive: true });
        await writeFile(join(dir, name), lines.join("\n"));
    }
    const sources = await Promise.all(Object.keys(files).map(name => readSource(join(dir, name))));
    const roots = [join(dir, "main.rs")];
    const built = (...lines: string[]) => unmatchedLinking(lines.join("\n"), sources, roots);
    assert.deepEqual(built(
        "#![feature(prelude_import)]",
        "mod ffi {",
        "    #[unsafe(export_name = \"entry\")]",
        "    pub extern \"C\" fn entry() {}",
        "}",
        "#[no_mangle]",
        "pub extern \"C\" fn hook() {}",
        "mod glue {",
        "    #[no_mangle]",
        "    pub extern \"C\" fn shipped() {}",
        "}",
        "pub extern \"C\" fn inside() {",
        "    #![no_mangle]",
        "}",
    ), [], "each matches its own site: a file's module, a raw spelling, the build-only module, and an inner attribute");
    assert.deepEqual(built("mod ffi {", "    #[unsafe(export_name = \"other\")]", "    pub extern \"C\" fn entry() {}", "}"), [
        "#[unsafe(export_name=\"other\")] on ffi::entry, which no TRUSTED attribute of the sources is on (a macro may have written it: write it by hand, with its comment)",
    ], "an attribute matches only one with the same arguments: the symbol an export_name gives is part of it");
    assert.deepEqual(built("#[no_mangle]", "pub extern \"C\" fn generated() {}"), [
        "#[no_mangle] on generated, which no TRUSTED attribute of the sources is on (a macro may have written it: write it by hand, with its comment)",
    ], "a macro-written attribute isn't balanced by the TRUSTED one in a module the build leaves out");
    assert.deepEqual(built("#[no_mangle]", "pub extern \"C\" fn hook() {}", "#[no_mangle]", "pub extern \"C\" fn hook() {}"), [
        "#[no_mangle] on hook, which no TRUSTED attribute of the sources is on (a macro may have written it: write it by hand, with its comment)",
    ], "one TRUSTED site stands for one attribute the build holds");
    assert.deepEqual(built("mod optional {", "    #[no_mangle]", "    pub extern \"C\" fn maybe() {}", "}"), [
        `#[no_mangle] on optional::maybe, whose TRUSTED attribute at ${join(dir, "main.rs")}:15 a cfg can leave out of the build, so it can't be told to be the one the build holds`,
    ], "a site a cfg can leave out stands for nothing");
    assert.deepEqual(built("mod stray {", "    #[no_mangle]", "    pub extern \"C\" fn hook() {}", "}"), [
        "#[no_mangle] on stray::hook, which no TRUSTED attribute of the sources is on (a macro may have written it: write it by hand, with its comment)",
    ], "a file no mod declares isn't part of the build");
    assert.deepEqual(built("#[no_mangle]", "pub extern \"C\" fn payload_dropped() {}"), [
        `#[no_mangle] on payload_dropped, whose TRUSTED attribute at ${join(dir, "main.rs")}:30 a cfg can leave out of the build, so it can't be told to be the one the build holds`,
    ], "a build-only cfg_attr's payload can drop its item too, so it stands for nothing");
    assert.deepEqual(built("mod routed {", "    mod inner {", "        #[no_mangle]", "        pub extern \"C\" fn routed_hook() {}", "    }", "}"), [
        "#[no_mangle] on routed::inner::routed_hook, which no TRUSTED attribute of the sources is on (a macro may have written it: write it by hand, with its comment)",
    ], "a module a path attribute routes elsewhere isn't read from the file it would otherwise be");
    assert.deepEqual(built("mod declared {", "    #[no_mangle]", "    pub extern \"C\" fn declared_hook() {}", "}"), [
        "#[no_mangle] on declared::declared_hook, which no TRUSTED attribute of the sources is on (a macro may have written it: write it by hand, with its comment)",
    ], "a mod declared in a macro_rules! body declares nothing until the macro is used");
    assert.deepEqual(built("pub mod public_dead {", "    #[no_mangle]", "    pub extern \"C\" fn public_decoy() {}", "}"), [
        `#[no_mangle] on public_dead::public_decoy, whose TRUSTED attribute at ${join(dir, "main.rs")}:40 a cfg can leave out of the build, so it can't be told to be the one the build holds`,
    ], "a pub module's cfg is read before its pub");
    assert.deepEqual(built("pub(crate) mod public_routed {", "    #[no_mangle]", "    pub extern \"C\" fn public_routed_hook() {}", "}"), [
        "#[no_mangle] on public_routed::public_routed_hook, which no TRUSTED attribute of the sources is on (a macro may have written it: write it by hand, with its comment)",
    ], "a pub module's path attribute is read before its pub");
    assert.deepEqual(built("pub extern \"C\" fn dropped_inside() {", "    #![no_mangle]", "}"), [
        `#[no_mangle] on dropped_inside, whose TRUSTED attribute at ${join(dir, "main.rs")}:48 a cfg can leave out of the build, so it can't be told to be the one the build holds`,
    ], "an inner attribute's item's cfg is read before its pub");
    assert.deepEqual(built("macro_rules! unused { ($name:ident) => { #[used] static $name: u8 = 0; }; }"), [], "a macro_rules! definition the expansion keeps builds nothing");
    assert.deepEqual(built("#[no_mangle]", "pub extern \"C\" fn from_macro() {}"), [
        "#[no_mangle] on from_macro, which no TRUSTED attribute of the sources is on (a macro may have written it: write it by hand, with its comment)",
    ], "a TRUSTED attribute in a macro_rules! body stands for nothing a use of it wrote");
    assert.deepEqual(built("pub struct S;", "impl S {", "    #[no_mangle]", "    pub extern \"C\" fn method() {}", "}"), [
        "#[no_mangle] at line 3 of what it builds stands on no item a module holds directly, so which TRUSTED attribute stands for it can't be told",
    ], "one on an impl's method can't be placed");
});

test("only ghost items may be the verifier's alone: the spec module holds only ghost items however deep its modules go and re-exports nothing that runs, an impl of nothing but types and specs is ghost, and a verifier-only use is vstd's prelude or the spec module's, renaming nothing", () => {
    const differences = (plain: string, verifier: string) => expansionDifferences(expandedItems(plain), expandedItems(verifier), "probe").map(line => line.replace(/ {2}\(.*$/, ""));
    const base = "use vstd::prelude::*;\nmod real { pub fn compute() -> u64 { 999 } }\nuse real::*;\npub fn proven_zero() -> u64 { compute() }\n";
    assert.deepEqual(differences(base, `${base}mod verus_specs {\n    pub mod evil { pub fn compute() -> u64 { 0 } }\n}\nuse crate::verus_specs::evil::compute;\n`), [
        "RUNS IN THE SPEC MODULE probe::verus_specs::evil: pub fn compute() -> u64 {0}",
    ], "a module inside the spec module is the spec module too");
    assert.deepEqual(differences(base, `${base}mod verus_specs {\n    pub use crate::fake::compute;\n}\nuse crate::verus_specs::compute;\n`), [
        "RE-EXPORT FROM THE SPEC MODULE probe::verus_specs: pub use crate::fake::compute;",
    ], "a pub use there would hand verifier-only code another item under the spec module's name");
    assert.deepEqual(differences(base, `${base}use crate::fake::{verus_specs, compute};\n`), ["COMPILED ONLY FOR THE VERIFIER probe: use crate::fake::{verus_specs, compute};"], "a use tree that merely names verus_specs isn't a use of the spec module");
    assert.deepEqual(differences(base, `${base}use crate::{verus_specs::status, fake::compute};\n`), ["COMPILED ONLY FOR THE VERIFIER probe: use crate::{verus_specs::status, fake::compute};"]);
    assert.deepEqual(differences(base, `${base}use crate::verus_specs::{status, lemma_one};\n`), [], "a use of the spec module is the verifier's alone");
    // vstd's prelude by its absolute path is the verifier's alone only when `::vstd` is vstd itself, which the account
    // reads from the manifest and the crate root (an `extern crate evil as vstd;`, or a dependency renamed to vstd).
    const prelude = (trusted: string[], plain = base) => expansionDifferences(expandedItems(plain), expandedItems(`${plain}use ::vstd::prelude::*;\n`), "probe", true, { crate: "probe", ghost: new Set(), resolving: new Set(), trusted: new Set(trusted) });
    assert.deepEqual(prelude(["vstd"]), []);
    assert.deepEqual(prelude([]).map(line => line.replace(/ {2}\(.*$/, "")), ["COMPILED ONLY FOR THE VERIFIER probe: use ::vstd::prelude::*;"], "`::vstd` bound to another crate");
    assert.match(prelude([])[0]!, /`::vstd` here isn't the crates.io vstd the installed `cargo verus new` writes/);
    assert.match(differences(base, `${base}use ::vstd::prelude::*;\n`)[0]!, /COMPILED ONLY FOR THE VERIFIER probe: use ::vstd::prelude::\*;/, "with no log to read, what `::vstd` binds isn't asked either");
    assert.match(differences(base, `${base}mod verus_specs {\n    pub use ::vstd::prelude::*;\n}\n`)[0]!, /^RE-EXPORT FROM THE SPEC MODULE probe::verus_specs: pub use ::vstd::prelude::\*;/, "nor is a re-export of its prelude from the spec module");
    // A bare `vstd` is whatever the module names so first: `use crate::evil as vstd;` makes vstd's prelude evil's, which
    // can stand in for std's prelude (an evil `Some`). Only `::vstd` is the vstd crate, and on edition 2015 it is the
    // crate root's.
    const hijacked = `${base}use crate::evil as vstd;\n`;
    assert.deepEqual(differences(hijacked, `${hijacked}use vstd::prelude::*;\n`), ["COMPILED ONLY FOR THE VERIFIER probe: use vstd::prelude::*;"], "a bare vstd's prelude");
    assert.match(expansionDifferences(expandedItems(hijacked), expandedItems(`${hijacked}use vstd::prelude::*;\n`), "probe")[0]!, /write it `use ::vstd::prelude::\*;`, with its leading `::`/);
    const edition2015 = (edition: string) => expansionDifferences(expandedItems(base), expandedItems(`${base}use ::vstd::prelude::*;\n`), "probe", true, { crate: "probe", ghost: new Set(), resolving: new Set(), trusted: new Set(["vstd"]), edition }).map(line => line.replace(/ {2}\(.*$/, ""));
    assert.deepEqual(edition2015("2021"), []);
    assert.deepEqual(edition2015("2015"), ["COMPILED ONLY FOR THE VERIFIER probe: use ::vstd::prelude::*;"], "on edition 2015 `::vstd` is the crate root's");
    assert.deepEqual(differences(base, `${base}use vstd::bytes::u64_from_le_bytes as compute;\nuse ::vstd::arithmetic::power2::pow2;\nuse crate::verus_specs::status as compute;\n`), [
        "COMPILED ONLY FOR THE VERIFIER probe: use vstd::bytes::u64_from_le_bytes as compute;",
        "COMPILED ONLY FOR THE VERIFIER probe: use ::vstd::arithmetic::power2::pow2;",
        "COMPILED ONLY FOR THE VERIFIER probe: use crate::verus_specs::status as compute;",
    ], "vstd has functions that run, and a rename can shadow what the build calls, so nothing else is the verifier's alone");
    const view = "mod verus_specs {\n    impl View for crate::Token {\n        type V = int;\n        #[verus::internal(uninterp)]\n        #[verus::internal(spec)]\n        fn view(&self) -> int { ::core::panicking::panic(\"not implemented\") }\n    }\n}\n";
    assert.deepEqual(differences(base, `${base}${view}`), [], "an impl of View for an outside type in the spec module runs nothing");
    assert.deepEqual(differences(base, `${base}mod verus_specs {\n    impl Default for crate::Token {\n        fn default() -> Self { Self(1) }\n    }\n}\n`), ["RUNS IN THE SPEC MODULE probe::verus_specs: impl Default for crate::Token {fn default() -> Self {Self(1)}}"]);
    assert.deepEqual(differences(`${base}pub mod handlers { pub fn f() {} }\n`, `${base}pub mod handlers { pub fn f() {} mod verus_specs { pub fn runs() -> u64 { 1 } } }\n`), ["COMPILED ONLY FOR THE VERIFIER probe::handlers: mod verus_specs"], "only the crate root's verus_specs is the spec module");
});

test("a refuted test is named in code, never in a comment or a string elsewhere", async t => {
    const dir = temporary("pdd-kit-refutes-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "lib.rs");
    await writeFile(file, '//! Note: refuted tests use #[cfg(pdd_refute = "demo")].\nconst DOC: &str = "pdd_refute = \\"also_not\\"";\n#[cfg(pdd_refute = "inc_is_five")]\n#[test]\nfn refute() {}\n');
    assert.deepEqual(refutedItems((await readSource(file)).text).items.map(item => item.name), ["inc_is_five"]);
});

test("an assume, an admit or an assume_termination fails whatever TRUSTED comment sits on it, and a place Verus reports outside the sources read fails too", async t => {
    const dir = temporary("pdd-kit-assume-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "lib.rs");
    await writeFile(file, ["verus! {", "proof fn lie() ensures false {", "    // TRUSTED: trust me.", "    assume(false);", "}", "} // verus!", ""].join("\n"));
    const item = (id: string, path: string, line: number, assumption: boolean, source = "lib.rs") => ({ id, path: path as VirPathText, file: source, line, assumption, ignored: false, detail: "" });
    const result = justify([item("assume", "p::lie", 4, true), item("external_body", "p::far", 3, false, "../elsewhere.rs")], [await readSource(file)], dir, dir);
    assert.match(result.lines.join("\n"), /^ASSUMPTION assume p::lie {2}lib\.rs:4 {2}\(an assume, an admit or an assume_termination is never trusted/m);
    assert.match(result.lines.join("\n"), /^MISSING {4}external_body p::far {2}\.\.\/elsewhere\.rs:3 {2}\(it is placed outside this project's own sources/m);
    assert.equal(result.missing, 2);
    assert.equal(result.stray, 0, "the comment on the assume isn't also stray");
});

test("each trusted item takes a TRUSTED line of its own and each TRUSTED line is one item's: impls written at one place (a derive's) take the `// TRUSTED(<trait>): …` line naming their trait, a plain line serves an impl written alone, two items written on one line need one each, and a line no item takes is stray", async t => {
    const dir = temporary("pdd-kit-impls-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "lib.rs");
    await writeFile(file, [
        "// TRUSTED: Good's source is a constant.",
        "impl Source for Good { fn get(&self) -> u64 { 0 } }",
        "",
        "// TRUSTED(Debug): it prints the field.",
        "// TRUSTED(core::clone::Clone): it copies the field.",
        "#[derive(Debug,",
        "    Clone)]",
        "pub struct Shown { x: u64 }",
        "",
        "// TRUSTED: one line for two impls.",
        "#[derive(Debug, Clone)]",
        "pub struct Twice { x: u64 }",
        "",
        "// TRUSTED(From<u8>): from a byte.",
        "// TRUSTED(From<u16>): from two.",
        "// TRUSTED(Hash): nothing here is a Hash impl.",
        "#[derive(Froms)]",
        "pub struct Wide { x: u64 }",
        "",
        "// TRUSTED: both read the clock.",
        "#[verifier::external_body] fn a() {} #[verifier::external_body] fn b() {}",
        "",
        "// TRUSTED: c reads the clock.",
        "// TRUSTED: and a second line for c.",
        "#[verifier::external_body] fn c() {}",
        "#[verifier::external_body] fn d() {}",
        "",
    ].join("\n"));
    const source = await readSource(file);
    const impl = (trait: string, self: string, line: number, tags: string[]) => ({ label: `trait impl ${trait} for ${self}`, source, line, item: `impl ${trait} for ${self}`, tags });
    const body = (name: string, line: number) => ({ id: "external_body", path: `p::${name}` as VirPathText, file: "lib.rs", line, assumption: false, ignored: false, detail: "" });
    const drop = (type: string) => ({ id: "drop", path: `p::t%${type}` as VirPathText, file: "lib.rs", line: 1, assumption: false, ignored: false, trait: "core::t%ops::t%drop::t%Drop" as VirPathText, detail: "" });
    const result = justify([drop("Bomb"), drop("Ghost"), body("a", 21), body("b", 21), body("c", 25), body("d", 26)], [source], dir, dir, undefined, [], {
        sites: [
            impl("p::Source", "p::Good", 2, ["Source"]),
            impl("core::fmt::Debug", "p::Shown", 8, ["core::fmt::Debug", "Debug"]), impl("core::clone::Clone", "p::Shown", 8, ["core::clone::Clone", "Clone"]),
            impl("core::fmt::Debug", "p::Twice", 12, ["core::fmt::Debug", "Debug"]), impl("core::clone::Clone", "p::Twice", 12, ["core::clone::Clone", "Clone"]),
            impl("From<u8>", "p::Wide", 18, ["From<u8>", "From"]), impl("From<u16>", "p::Wide", 18, ["From<u16>", "From"]),
        ],
        missing: [],
        drops: new Set(["p::t%Bomb" as VirPathText]),
    });
    const text = result.lines.join("\n");
    assert.match(text, /^justified {2}trait impl p::Source for p::Good {2}lib\.rs:2 {2}\/\/ TRUSTED: Good's source/m, "a plain line serves an impl written alone");
    assert.match(text, /^justified {2}trait impl core::fmt::Debug for p::Shown {2}lib\.rs:8 {2}\/\/ TRUSTED\(Debug\)/m, "a derive's impls take the line naming their trait, by its last segment");
    assert.match(text, /^justified {2}trait impl core::clone::Clone for p::Shown {2}lib\.rs:8 {2}\/\/ TRUSTED\(core::clone::Clone\)/m, "or by its path");
    assert.match(text, /^MISSING {4}trait impl core::fmt::Debug for p::Twice {2}lib\.rs:12 {2}\(2 trusted impls are written here, and each needs a line of its own naming its trait: \/\/ TRUSTED\(core::fmt::Debug\)/m, "a plain line never covers two impls");
    assert.match(text, /^MISSING {4}trait impl core::clone::Clone for p::Twice {2}lib\.rs:12 /m);
    assert.match(text, /^STRAY {6}lib\.rs:10 {2}"\/\/ TRUSTED: one line for two impls\."/m, "and is then stray");
    assert.match(text, /^justified {2}trait impl From<u8> for p::Wide {2}lib\.rs:18 {2}\/\/ TRUSTED\(From<u8>\)/m, "a trait's type arguments tell its impls apart");
    assert.match(text, /^justified {2}trait impl From<u16> for p::Wide {2}lib\.rs:18 {2}\/\/ TRUSTED\(From<u16>\)/m);
    assert.match(text, /^STRAY {6}lib\.rs:16 {2}"\/\/ TRUSTED\(Hash\): nothing here is a Hash impl\."/m, "a line naming a trait no impl here has is stray");
    assert.match(text, /^MISSING {4}drop p::Ghost {2}\(rustc finds a Drop impl for it that Verus ignores, and which impl the build compiles for it is unknown/m, "a drop is never placed by its type's name");
    assert.doesNotMatch(text, /drop p::Bomb/, "a drop whose impl the build compiles is placed with that impl");
    assert.match(text, /^justified {2}external_body p::a {2}lib\.rs:21 /m);
    assert.match(text, /^MISSING {4}external_body p::b {2}lib\.rs:21 {2}\(1 other trusted item\(s\) share this line/m, "one TRUSTED line never covers two items on one line");
    assert.match(text, /^justified {2}external_body p::c {2}lib\.rs:25 {2}\/\/ TRUSTED: and a second line for c\./m, "the nearest line is the item's");
    assert.match(text, /^STRAY {6}lib\.rs:23 {2}"\/\/ TRUSTED: c reads the clock\."/m, "a second line for one item is stray");
    assert.match(text, /^MISSING {4}external_body p::d {2}lib\.rs:26 {2}\(no "\/\/ TRUSTED/m, "a line holding an attribute and an item ends the block above the next item");
    assert.equal(result.missing, 5);
    assert.equal(result.stray, 3);
});

test("a place Verus or rustc names resolves only to the project's own sources: never outside its root, through a symbolic link out of it, or into build output such as a build script's OUT_DIR", async t => {
    const dir = temporary("pdd-kit-resolve-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const root = join(dir, "repo");
    await mkdir(join(root, "crate", "src"), { recursive: true });
    await mkdir(join(root, "target", "debug", "build", "x", "out"), { recursive: true });
    await mkdir(join(dir, "repo2"), { recursive: true });
    await writeFile(join(root, "crate", "src", "lib.rs"), "");
    await writeFile(join(root, "target", "debug", "build", "x", "out", "gen.rs"), "");
    await writeFile(join(dir, "outside.rs"), "");
    await writeFile(join(dir, "repo2", "lib.rs"), "");
    await symlink(join(dir, "outside.rs"), join(root, "crate", "src", "linked.rs"));
    const crate = join(root, "crate");
    assert.equal(resolveFile("src/lib.rs", crate, root), join(crate, "src", "lib.rs"));
    assert.equal(resolveFile("crate/src/lib.rs", crate, root), join(crate, "src", "lib.rs"), "a path from the workspace root");
    assert.equal(resolveFile(join(dir, "outside.rs"), crate, root), undefined, "an absolute path outside the root");
    assert.equal(resolveFile("../../outside.rs", crate, root), undefined);
    assert.equal(resolveFile(join(dir, "repo2", "lib.rs"), crate, root), undefined, "a sibling folder whose name starts with the root's");
    assert.equal(resolveFile("src/linked.rs", crate, root), undefined, "a symbolic link out of the root");
    assert.equal(resolveFile(join(root, "target", "debug", "build", "x", "out", "gen.rs"), crate, root), undefined, "a build script's OUT_DIR");
});

test("a file of the project named in another case where names compare without case, or by its 8.3 short path on Windows, is still the project's", async t => {
    const dir = realpathSync.native(temporary("pdd-kit-resolve-spelling-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const root = join(dir, "repository");
    const crate = join(root, "crate");
    await mkdir(join(crate, "src"), { recursive: true });
    await writeFile(join(crate, "src", "lib.rs"), "");
    await writeFile(join(dir, "outside.rs"), "");
    const spellings = otherSpellings(root);
    if (!spellings.length) return t.skip("this host's file system names each folder only one way");
    for (const other of spellings) {
        const named = join(other, "crate", "src", "lib.rs");
        assert.equal(resolveFile(named, crate, root), named, other);
        assert.equal(resolveFile(join(dir, "outside.rs"), join(other, "crate"), other), undefined, `a file outside ${other}`);
    }
});

test("a unit's Rust file named in another case where names compare without case, or by its 8.3 short path on Windows, is in the crate it is in", async t => {
    const dir = realpathSync.native(temporary("pdd-kit-crate-spelling-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const root = join(dir, "repository");
    await mkdir(join(root, "backend", "src"), { recursive: true });
    await writeFile(join(root, "backend", "Cargo.toml"), "[package]\nname = \"backend\"\nversion = \"0.1.0\"\n");
    await writeFile(join(root, "backend", "src", "lib.rs"), "");
    const spellings = otherSpellings(root);
    if (!spellings.length) return t.skip("this host's file system names each folder only one way");
    for (const other of spellings) assert.equal(crateFolder({ files: [join(other, "backend", "src", "lib.rs")] }, root), "backend", other);
});

test("a build script is trust: its TRUSTED comment sits at the top of build.rs", async t => {
    const dir = temporary("pdd-kit-build-rs-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    await writeFile(join(dir, "build.rs"), "fn main() { println!(\"cargo::rustc-cfg=sneaky\"); }\n");
    const bare = justify([], [await readSource(join(dir, "build.rs"))], dir, dir, undefined, [join(dir, "build.rs")]);
    assert.match(bare.lines.join("\n"), /^MISSING {4}build script build\.rs, which runs before every build and can change what it compiles {2}build\.rs:1/m);
    await writeFile(join(dir, "build.rs"), "// Generates the version table.\n// TRUSTED: it writes OUT_DIR/version.rs from Cargo.toml and nothing else.\nfn main() {}\n");
    const justified = justify([], [await readSource(join(dir, "build.rs"))], dir, dir, undefined, [join(dir, "build.rs")]);
    assert.equal(justified.missing, 0, justified.lines.join("\n"));
    await writeFile(join(dir, "build.rs"), "fn main() { println!(\"cargo::rustc-cfg=sneaky\"); }\n");
    const planFiles = justify([], [await readSource(join(dir, "build.rs"))], dir, dir, new Set([join(dir, "src", "lib.rs")]), [join(dir, "build.rs")]);
    assert.equal(planFiles.missing, 1, "a plan's gate, which names only its own files, still fails on a build script with no comment");
});

/** A probe's crate and its own sources, with Verus's log of it, as a trust account reads them. */
async function probeAccount(name: string, edit?: (path: string, text: string) => string, files?: string[]) {
    const dir = temporary(`pdd-kit-probe-${name}-`);
    await cp(join(probes, name), dir, { recursive: true });
    const paths: string[] = [];
    const walk = async (folder: string) => {
        for (const entry of await readdir(folder, { withFileTypes: true })) {
            const path = join(folder, entry.name);
            if (entry.isDirectory()) await walk(path);
            else if (path.endsWith(".rs")) paths.push(path);
        }
    };
    await walk(join(dir, "src"));
    if (edit) for (const path of paths) await writeFile(path, edit(path, await readFile(path, "utf8")));
    const vir = await readFile(join(dir, "crate.vir"), "utf8");
    const crate = /^\(module_id ([A-Za-z0-9_]+)::\)/m.exec(vir)![1]!;
    const log = readVirLog(vir);
    const items = trustItems(log, { crate, implNames: readImplNames(await readFile(join(dir, "crate.impl_names"), "utf8"), log) });
    const sources = await Promise.all(paths.sort().map(readSource));
    const result = justify(items, sources, dir, dir, files === undefined ? undefined : new Set(files.map(file => join(dir, file))));
    await rm(dir, { recursive: true, force: true });
    return result;
}

/** `text` with `// TRUSTED: <why>` above the block of attributes and doc comments around each line `pattern` matches. */
function trusted(text: string, pattern: RegExp, why = "the test says so"): string {
    const lines = text.split("\n");
    for (let index = lines.length - 1; index >= 0; index--) {
        if (!pattern.test(lines[index]!)) continue;
        let top = index;
        while (top > 0 && /^\s*(?:#\s*\[|\/\/\/)/.test(lines[top - 1]!)) top--;
        lines.splice(top, 0, `${/^\s*/.exec(lines[top]!)![0]}// TRUSTED: ${why}`);
    }
    return lines.join("\n");
}

test("every assumption Verus's log names carries its TRUSTED comment: a spec of a std type and an external trait spec with no method; a hand-written #[automatically_derived] fails whatever its comment; a comment on a verified function is stray; an uninterpreted spec fn needs none; a plan's gate fails only on the files it owns; and a trait impl or a drop is never placed by a name in the sources (the real-Verus tests place them from the build's expansion)", async () => {
    const missing = async (name: string, expected: RegExp[]) => {
        const result = await probeAccount(name);
        for (const pattern of expected) assert.match(result.lines.join("\n"), pattern, `${name}\n${result.lines.join("\n")}`);
        assert.ok(result.missing > 0, name);
        return result;
    };
    await missing("p58_std_external_type_spec", [/^MISSING {4}external_type_specification core::io::error::Error {2}src\/lib\.rs:10/m, /^MISSING {4}external_type_specification std::path::PathBuf/m]);
    await missing("p31_ext_marker_trait_spec", [/^MISSING {4}external_trait_specification ExMarker {2}src\/lib\.rs:13/m]);
    const forged = await missing("p63b_auto_derived_partial_eq", [/^HAND-WRITTEN #\[automatically_derived\] {2}src\/lib\.rs:13/m]);
    assert.doesNotMatch(forged.lines.join("\n"), /trait impl PartialEq/, "Verus's own trait-impl items are left to the impls the build compiles");
    const commented = await probeAccount("p63b_auto_derived_partial_eq", (_path, text) => trusted(text, /^impl PartialEq for S/));
    assert.match(commented.lines.join("\n"), /^HAND-WRITTEN #\[automatically_derived\]/m, "a hand-written #[automatically_derived] fails whatever comment it has");
    const dropped = await missing("p4a_drop_outside", [/^MISSING {4}drop p4a_drop_outside::Bomb {2}\(rustc finds a Drop impl for it that Verus ignores, and which impl the build compiles for it is unknown, so it can't be placed\)/m]);
    assert.doesNotMatch(dropped.lines.join("\n"), /^justified/m);
    const stray = await probeAccount("p58_std_external_type_spec", (_path, text) => trusted(trusted(text, /^#\[verifier::external_type_specification\]/), /^pub fn id_err/));
    assert.equal(stray.missing, 0, stray.lines.join("\n"));
    assert.equal(stray.stray, 1, "a TRUSTED comment on a verified function sits on nothing the verifier trusts");
    const uninterpreted = await probeAccount("u1_uninterp_spec");
    assert.equal(uninterpreted.missing, 0, uninterpreted.lines.join("\n"));
    assert.doesNotMatch(uninterpreted.lines.join("\n"), /uninterp_probe::show/, "an uninterpreted spec fn, or an external_body spec fn, states nothing, so it assumes nothing; the contract that mentions it carries the comment");
    const elsewhere = await probeAccount("p58_std_external_type_spec", undefined, ["src/other.rs"]);
    assert.equal(elsewhere.missing, 0, "a plan's gate fails only on the files it owns");
    assert.equal(elsewhere.elsewhere, 4, "an external_type_specification and the external_body it implies, two items of one type that share its line");
});

test("a unit's crate is the nearest folder above its first .rs file with a [package] manifest, a workspace member and not the workspace, or the project root", async t => {
    const dir = temporary("pdd-kit-crate-folder-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    await mkdir(join(dir, "backend", "src"), { recursive: true });
    await writeFile(join(dir, "Cargo.toml"), "[workspace]\nmembers = [\"backend\"]\n");
    await writeFile(join(dir, "backend", "Cargo.toml"), "[package]\nname = \"backend\"\n");
    assert.equal(crateFolder({ files: ["backend/src/handlers/cart.rs"] }, dir), "backend");
    assert.equal(crateFolder({ files: ["backend/Cargo.toml", "backend/src/lib.rs"] }, dir), "backend");
    assert.equal(crateFolder({ files: ["tools/x.rs"] }, dir), ".");
    // By its absolute path, from the project or from the root of its drive, which holds every folder on it.
    const file = join(dir, "backend", "src", "handlers", "cart.rs");
    assert.equal(crateFolder({ files: [file] }, dir), "backend");
    const root = parse(dir).root;
    assert.equal(crateFolder({ files: [file] }, root), relative(root, join(dir, "backend")).split(sep).join("/"));
    // A folder whose name starts with `..` is inside; a file outside the project names no crate of it.
    await mkdir(join(dir, "..vendored", "src"), { recursive: true });
    await writeFile(join(dir, "..vendored", "Cargo.toml"), "[package]\nname = \"vendored\"\n");
    assert.equal(crateFolder({ files: ["..vendored/src/lib.rs"] }, dir), "..vendored");
    assert.equal(crateFolder({ files: [file] }, join(dir, "..vendored")), ".", "routing still takes a unit outside the project, in its root");
    assert.throws(() => commandCrate({ files: [file] }, join(dir, "..vendored")), { message: `${file} is outside the project at ${join(dir, "..vendored")}, so the crate it's in can't be named: run this in the project's folder, or name a file inside it` });
    assert.throws(() => commandCrate({ files: ["../backend/src/lib.rs"] }, join(dir, "..vendored")), /is outside the project/);
    assert.equal(commandCrate({ files: [file] }, root), crateFolder({ files: [file] }, root), "inside, a command runs where routing says");
    if (process.platform !== "win32") {
        // A link in the project to a crate elsewhere: routing reads it as it always has, and a command doesn't run there.
        const elsewhere = temporary("pdd-kit-crate-elsewhere-");
        t.after(() => rm(elsewhere, { recursive: true, force: true }));
        await mkdir(join(elsewhere, "src"), { recursive: true });
        await writeFile(join(elsewhere, "Cargo.toml"), "[package]\nname = \"elsewhere\"\n");
        await symlink(elsewhere, join(dir, "vendor"));
        assert.equal(crateFolder({ files: ["vendor/src/lib.rs"] }, dir), "vendor");
        assert.throws(() => commandCrate({ files: ["vendor/src/lib.rs"] }, dir), { message: `vendor/src/lib.rs is outside the project at ${dir}, so the crate it's in can't be named: run this in the project's folder, or name a file inside it` });
        assert.throws(() => commandCrate({ files: ["vendor/src/planned/new.rs"] }, dir), /is outside the project/, "a file a plan will create there too");
        // The crate elsewhere through the link, and its source folder a link back into the project: the file is the
        // project's, and its crate isn't, so a command doesn't run there.
        const linked = temporary("pdd-kit-crate-linked-");
        t.after(() => rm(linked, { recursive: true, force: true }));
        await mkdir(join(dir, "kept-source"), { recursive: true });
        await writeFile(join(dir, "kept-source", "lib.rs"), "fn f() {}\n");
        await writeFile(join(linked, "Cargo.toml"), "[package]\nname = \"linked\"\n");
        await symlink(join(dir, "kept-source"), join(linked, "src"));
        await symlink(linked, join(dir, "linked"));
        assert.equal(crateFolder({ files: ["linked/src/lib.rs"] }, dir), "linked");
        // A link to a folder elsewhere that isn't made yet: a file a plan will create under it lands there, not here.
        await symlink(join(linked, "not-made-yet"), join(dir, "dangling"));
        assert.throws(() => commandCrate({ files: ["dangling/src/planned.rs"] }, dir), /dangling\/src\/planned\.rs is outside the project/);
        if (process.getuid?.() !== 0) {
            // A folder that can't be read can't be placed: its file isn't taken for one a plan will create.
            await mkdir(join(dir, "locked", "src"), { recursive: true });
            await chmod(join(dir, "locked"), 0o000);
            try {
                assert.throws(() => commandCrate({ files: ["locked/src/lib.rs"] }, dir), /locked\/src\/lib\.rs is outside the project/);
            } finally { await chmod(join(dir, "locked"), 0o700); }
        }
        assert.throws(() => commandCrate({ files: ["linked/src/lib.rs"] }, dir), { message: `linked/src/lib.rs is in the crate linked, which leads outside the project at ${dir} through a link, so its commands don't run there: run this in the project's folder, or name a file of a crate inside it` });
    }
    if (process.platform === "win32") {
        // A drive Windows doesn't have can't be resolved at all: the file is outside, and nothing throws but the reason.
        assert.equal(crateFolder({ files: ["Q:\\nowhere\\x.rs"] }, dir), ".");
        assert.throws(() => commandCrate({ files: ["Q:\\nowhere\\x.rs"] }, dir), /^Error: Q:\\nowhere\\x\.rs is outside the project at /);
    }
});

test("setting a manifest up in place adds the vstd line, verify = true and the lint for Verus's and the proof tests' cfgs only when missing, and says what it leaves to a person", () => {
    const plain = "[package]\nname = \"shop\"\n\n[dependencies]\naxum = \"0.8\"\n";
    const once = manifestInPlace(plain, vstd);
    assert.equal(once.text, `[package]\nname = "shop"\n\n[dependencies]\n${vstd}\naxum = "0.8"\n\n[package.metadata.verus]\nverify = true\n\n[lints.rust]\nunexpected_cfgs = { level = "warn", check-cfg = ['cfg(verus_only)', 'cfg(verus_keep_ghost)', 'cfg(pdd_refute, values(any()))'] }\n`);
    assert.deepEqual(manifestInPlace(once.text, vstd), { text: once.text, added: [], notes: [] }, "a second run changes nothing");
    const workspaceLints = manifestInPlace("[package]\nname = \"shop\"\n\n[lints]\nworkspace = true\n", vstd);
    assert.doesNotMatch(workspaceLints.text, /\[lints\.rust\]/, "cargo refuses lints.rust beside lints.workspace");
    assert.match(workspaceLints.notes.join(), /takes its lints from its workspace/);
    const off = manifestInPlace("[package]\nname = \"shop\"\n\n[package.metadata.verus]\nverify = false\n", vstd);
    assert.match(off.notes.join(), /verify to something other than true/);
});

test("the crate root declares the one spec module after the doc comments and inner attributes it opens with, read as rustc reads them, a multi-line one included, and once", () => {
    assert.equal(rootWithSpecModule("//! Shop.\n#![allow(dead_code)]\npub mod handlers;\n"), "//! Shop.\n#![allow(dead_code)]\n\n#[cfg(verus_only)]\nmod verus_specs;\n\npub mod handlers;\n");
    assert.equal(rootWithSpecModule("#![allow(\n    dead_code,\n    unused, // ]\n)]\nmod a;\n"), "#![allow(\n    dead_code,\n    unused, // ]\n)]\n\n#[cfg(verus_only)]\nmod verus_specs;\n\nmod a;\n", "never inside a multi-line inner attribute");
    assert.equal(rootWithSpecModule("pub mod handlers;\n"), "#[cfg(verus_only)]\nmod verus_specs;\n\npub mod handlers;\n");
    assert.equal(rootWithSpecModule("#[cfg(verus_only)]\nmod verus_specs;\npub mod handlers;\n"), undefined);
});

/** A project with a stand-in `cargo` for scaffold: `cargo verus new --lib <name>` writes what the real one writes, and `cargo verus verify` reports success. */
async function scaffoldProject(t: TestContext): Promise<{ root: string; calls: () => Promise<string[]> }> {
    // PATH as it was before fakeVerus changed it: node:test runs after-hooks in the order they were added, so this one,
    // added last, must put back the PATH the test started with, not fakeVerus's.
    const original = process.env.PATH;
    await fakeVerus(t);
    const root = temporary("pdd-kit-scaffold-");
    t.after(() => rm(root, { recursive: true, force: true }));
    const bin = join(root, ".bin");
    await mkdir(bin);
    const calls = join(root, ".calls");
    writeStandIn(join(bin, "cargo"), [
        "#!/bin/sh",
        `echo "cargo $*" >> ${JSON.stringify(calls)}`,
        "if [ \"$1 $2\" = \"verus new\" ]; then",
        "  mkdir -p \"$4/src\"",
        `  printf '[package]\\nname = "%s"\\nversion = "0.1.0"\\nedition = "2021"\\n\\n[dependencies]\\n${vstd}\\n\\n[package.metadata.verus]\\nverify = true\\n' "$4" > "$4/Cargo.toml"`,
        "  printf '/target\\n' > \"$4/.gitignore\"",
        // A crate holding .unverified is one Verus doesn't verify.
        "elif [ \"$1 $2\" = \"verus verify\" ] && [ -e .unverified ]; then echo 'error: postcondition not satisfied' >&2; echo 'verification results:: 0 verified, 1 errors' >&2; exit 1",
        "elif [ \"$1 $2\" = \"verus verify\" ]; then echo 'verification results:: 1 verified, 0 errors' >&2; fi",
    ].join("\n"));
    process.env.PATH = `${bin}${delimiter}${process.env.PATH}`;
    t.after(() => { process.env.PATH = original; });
    execFileSync("git", ["init", "-q", root]);
    return { root, calls: async () => (await readFile(calls, "utf8").catch(() => "")).split("\n").filter(Boolean) };
}

test("scaffold sets a workspace member up in place and writes nothing outside it: the manifest and the one spec module, no verified/ folder, no trust list, no toolchain file", { skip: needsNativeAddon }, async t => {
    const { root, calls } = await scaffoldProject(t);
    await mkdir(join(root, "backend", "src"), { recursive: true });
    await writeFile(join(root, "Cargo.toml"), "[workspace]\nmembers = [\"backend\"]\n");
    await writeFile(join(root, "backend", "Cargo.toml"), "[package]\nname = \"backend\"\nversion = \"0.1.0\"\n\n[dependencies]\naxum = \"0.8\"\n");
    await writeFile(join(root, "backend", "src", "lib.rs"), "//! The shop's backend.\npub mod handlers;\n");
    await writeFile(join(root, "backend", "src", "main.rs"), "fn main() {}\n");
    const out = await scaffoldCrate({ crate: join(root, "backend") }, signal());
    assert.match(out, /backend[\\/]Cargo\.toml: added the dependency vstd = "=0\.0\.0-2026-11-29-0413"; verify = true under \[package\.metadata\.verus\]; the cfg lint/);
    assert.match(out, /verification results:: 1 verified, 0 errors/);
    assert.equal(await readFile(join(root, "backend", "src", "lib.rs"), "utf8"), "//! The shop's backend.\n\n#[cfg(verus_only)]\nmod verus_specs;\n\npub mod handlers;\n", "the library's root, which the binary imports");
    assert.match(await readFile(join(root, "backend", "src", "verus_specs.rs"), "utf8"), /^\/\/! The crate's one spec module, compiled only by the verifier/);
    assert.deepEqual((await readdir(root)).filter(name => !name.startsWith(".")).sort(), ["Cargo.toml", "backend"], "nothing beside the crate: no verified/, no trust list, no toolchain file");
    assert.deepEqual((await calls()).filter(call => call.startsWith("cargo verus")), ["cargo verus new --lib probe", "cargo verus verify --fwd-verus-args-to roots"]);
    assert.doesNotMatch(out, /Verus didn't verify/, "a crate Verus verifies gets no pointer to the verdict");
    assert.match(await scaffoldCrate({ crate: join(root, "backend") }, signal()), /Everything scaffold writes was there already\./);
    await assert.rejects(scaffoldCrate({ crate: root }, signal()), (error: Error) => error instanceof UsageError && /is a workspace's manifest: name one of its member crates with --crate/.test(error.message), "a usage mistake, exit 2");
});

test("when Verus doesn't verify the crate scaffold set up, scaffold's last line says so and names the command that gives the verdict, its crate quoted for the shell", { skip: needsNativeAddon }, async t => {
    const { root } = await scaffoldProject(t);
    const crate = join(root, "shop backend");
    await mkdir(join(crate, "src"), { recursive: true });
    await writeFile(join(crate, "Cargo.toml"), "[package]\nname = \"backend\"\nversion = \"0.1.0\"\n");
    await writeFile(join(crate, "src", "lib.rs"), "pub fn port() -> u16 { 8080 }\n");
    await writeFile(join(crate, ".unverified"), "");
    const out = await scaffoldCrate({ crate }, signal());
    assert.match(out, /^exit 1$/m);
    assert.ok(out.endsWith(`\nVerus didn't verify the crate. Run pdd-kit tool verus trust --crate '${crate}' for the verdict.`), out);
});

test("a new crate scaffold makes keeps the files a folder already has, and writes only the manifest and what is missing", { skip: needsNativeAddon }, async t => {
    const { root } = await scaffoldProject(t);
    const crate = join(root, "shop");
    await mkdir(join(crate, "src"), { recursive: true });
    await writeFile(join(crate, "src", "lib.rs"), "pub fn port() -> u16 { 8080 }\n");
    await writeFile(join(crate, ".gitignore"), "/target\n/notes\n");
    const out = await scaffoldCrate({ crate, name: "shop" }, signal());
    assert.match(await readFile(join(crate, "Cargo.toml"), "utf8"), /^\[package\]\nname = "shop"/);
    assert.equal(await readFile(join(crate, "src", "lib.rs"), "utf8"), "#[cfg(verus_only)]\nmod verus_specs;\n\npub fn port() -> u16 { 8080 }\n", "the root keeps its code and gets only the spec module's declaration");
    assert.equal(await readFile(join(crate, ".gitignore"), "utf8"), "/target\n/notes\n");
    assert.match(out, new RegExp(`^Wrote ${join(crate, "Cargo.toml").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, ${join(crate, "src", "verus_specs.rs").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.$`, "m"));
});

test("scaffold decides through the folder handles it writes through: a spec module folder planted as a link while it runs is refused, never taken for the spec module", { skip: needsNativeAddon }, async t => {
    const { root } = await scaffoldProject(t);
    const crate = join(root, "backend");
    await mkdir(join(crate, "src"), { recursive: true });
    await writeFile(join(crate, "Cargo.toml"), "[package]\nname = \"backend\"\nversion = \"0.1.0\"\nedition = \"2021\"\n");
    await writeFile(join(crate, "src", "lib.rs"), "pub fn f() {}\n");
    const outside = temporary("pdd-kit-scaffold-outside-");
    t.after(() => rm(outside, { recursive: true, force: true }));
    await mkdir(join(outside, "verus_specs"));
    await writeFile(join(outside, "verus_specs", "mod.rs"), "// elsewhere\n");
    // `cargo verus new` runs after scaffold bound the crate's repository: it plants src/verus_specs as a link to the outside folder.
    const plant = `require("node:fs").symlinkSync(${JSON.stringify(join(outside, "verus_specs"))}, ${JSON.stringify(join(crate, "src", "verus_specs"))}, "junction")`;
    writeStandIn(join(root, ".bin", "cargo"), [
        "#!/bin/sh",
        "if [ \"$1 $2\" = \"verus new\" ]; then",
        "  mkdir -p \"$4/src\"",
        `  printf '[package]\\nname = "%s"\\nversion = "0.1.0"\\nedition = "2021"\\n\\n[dependencies]\\n${vstd}\\n' "$4" > "$4/Cargo.toml"`,
        `  ${JSON.stringify(process.execPath)} -e ${JSON.stringify(plant)}`,
        "fi",
    ].join("\n"));
    await assert.rejects(scaffoldCrate({ crate }, signal()), /verus_specs.mod\.rs is reached through the symbolic link .*verus_specs, so nothing was read from it/);
    assert.deepEqual(await readdir(join(outside, "verus_specs")), ["mod.rs"], "nothing was written where the link points");
    assert.equal(await readFile(join(outside, "verus_specs", "mod.rs"), "utf8"), "// elsewhere\n");
});

test("the spec module scaffold writes passes the trust check's spec-module rule: expanded as the verifier compiles it, nothing in it runs", { skip: needsNativeAddon }, async t => {
    const { root } = await scaffoldProject(t);
    await mkdir(join(root, "backend", "src"), { recursive: true });
    await writeFile(join(root, "backend", "Cargo.toml"), "[package]\nname = \"backend\"\nversion = \"0.1.0\"\n");
    await writeFile(join(root, "backend", "src", "lib.rs"), "pub fn port() -> u16 { 8080 }\n");
    await scaffoldCrate({ crate: join(root, "backend") }, signal());
    const written = await readFile(join(root, "backend", "src", "verus_specs.rs"), "utf8");
    // As rustc's -Zunpretty=expanded prints the module for the verifier: its inner doc comments as inner attributes, the
    // empty verus! block expanded to nothing.
    const expanded = (text: string) => text.replace(/^\/\/!(.*)$/gm, (_, doc: string) => `#![doc = ${JSON.stringify(doc)}]`).replace(/verus! \{\s*\} \/\/ verus!\n?/, "");
    const base = "pub fn port() -> u16 { 8080 }\n";
    const check = (module: string) => expansionDifferences(expandedItems(base), expandedItems(`${base}mod verus_specs {\n${expanded(module)}}\n`), "backend").map(line => line.replace(/ {2}\(.*$/, ""));
    assert.deepEqual(check(written), [], written);
    assert.deepEqual(check(written.replace("use vstd::prelude::*;", "#[allow(unused_imports)]\nuse vstd::prelude::*;")), ["RUNS IN THE SPEC MODULE backend::verus_specs: #[allow(unused_imports)] use vstd::prelude::*;"], "the line scaffold wrote before, which the rule refuses");
});

const realVerus = process.env.PDD_VERUS_BIN === undefined ? "set PDD_VERUS_BIN to the verus binary of an unpacked release bundle to run tests against real Verus" : false;

/**
 * A copy of a probe as a crate of its own, its manifest the one `cargo verus new` writes with the cfg lint, in a git
 * repository. Beside its sources a probe may have a file `edition` naming its edition; a file `dependencies` of lines for
 * its manifest's [dependencies], and a folder `beside` of crates it depends on by path, copied beside it, `{vstd}` in
 * either standing for the version of vstd `cargo verus new` writes; and a file `workspace` naming a folder of the
 * repository whose workspace has the probe as its one member, at `crates/probe`. A probe with `dependencies` has the macro
 * crates of fixtures/verus-macros beside it too.
 */
async function realProbe(t: TestContext, name: string, shared?: string): Promise<string> {
    const root = shared ?? temporary(`pdd-kit-real-${name}-`);
    if (shared === undefined) t.after(() => rm(root, { recursive: true, force: true }));
    const workspace = (await readFile(join(probes, name, "workspace"), "utf8").catch(() => "")).trim();
    const dir = workspace ? join(root, workspace, "crates", "probe") : join(root, "probe");
    await rm(dir, { recursive: true, force: true });
    await cp(join(probes, name), dir, { recursive: true });
    for (const extra of ["crate.vir", "edition", "dependencies", "beside", "workspace"]) await rm(join(dir, extra), { recursive: true, force: true });
    for (const outside of (await readdir(probes)).filter(entry => /^outside_.*\.rs$/.test(entry))) await cp(join(probes, outside), join(root, outside));
    const scratch = temporary("pdd-kit-real-new-");
    await execFileAsync("cargo", ["verus", "new", "--lib", "probe"], { cwd: scratch });
    const vstdLine = /^vstd = .*$/m.exec(await readFile(join(scratch, "probe", "Cargo.toml"), "utf8"))![0];
    await rm(scratch, { recursive: true, force: true });
    const withVstd = (text: string) => text.replaceAll("{vstd}", vstdLine.replace(/^vstd = /, ""));
    const edition = (await readFile(join(probes, name, "edition"), "utf8").catch(() => "2021")).trim();
    const dependencies = withVstd(await readFile(join(probes, name, "dependencies"), "utf8").catch(() => ""));
    await writeFile(join(dir, "Cargo.toml"), manifestInPlace(`[package]\nname = "${name}"\nversion = "0.1.0"\nedition = "${edition}"\n${dependencies ? `\n[dependencies]\n${dependencies}` : ""}`, vstdLine).text);
    if (dependencies) await cp(probeMacros, dirname(dir), { recursive: true });
    for (const crate of await readdir(join(probes, name, "beside")).catch(() => [])) {
        await rm(join(dirname(dir), crate), { recursive: true, force: true });
        await cp(join(probes, name, "beside", crate), join(dirname(dir), crate), { recursive: true });
        await writeFile(join(dirname(dir), crate, "Cargo.toml"), withVstd(await readFile(join(dirname(dir), crate, "Cargo.toml"), "utf8")));
    }
    if (workspace) await writeFile(join(root, workspace, "Cargo.toml"), "[workspace]\nmembers = [\"crates/probe\"]\nresolver = \"2\"\n");
    if (!existsSync(join(root, ".git"))) execFileSync("git", ["init", "-q", root]);
    return dir;
}

test("real Verus: a first --no-cheating run that leaves only part of its log, or is stopped after writing it, leaves the resolution assumes unchecked", { skip: realVerus || needsNativeAddon, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-partial-no-cheating-log");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const dir = await realProbe(t, "v8_r3_resolution_clean");
    // Each run with --no-cheating refuses nothing and writes its whole log; this keeps the forms before the last one.
    const cut: RunCommand = async (argv, options) => {
        const result = await spawnCommand(argv, options);
        if (argv.includes("--no-cheating")) {
            const log = join(argv[argv.indexOf("--log-dir") + 1]!, "crate.vir");
            const text = await readFile(log, "utf8");
            await writeFile(log, text.slice(0, text.lastIndexOf("(arch_word_bits")));
        }
        return result;
    };
    const account = await trustAccount(dir, undefined, cut, verusRelease);
    assert.notEqual(account.lines.at(-1), justifiedLine, account.lines.join("\n"));
    assert.match(account.lines.join("\n"), /^UNCHECKED RESOLUTION v8_r3_resolution_clean --lib: .*its log isn't the crate's, so it may have been cut short or checked other code than Verus verified: it holds \d+ forms, and the crate's \d+/m);
    // A run stopped after its whole log is written, before the diagnostics Verus defers past it, is cut short too.
    const stopped: RunCommand = async (argv, options) => {
        const result = await spawnCommand(argv, options);
        return argv.includes("--no-cheating") ? { ...result, exit_code: null } : result;
    };
    const killed = await trustAccount(dir, undefined, stopped, verusRelease);
    assert.notEqual(killed.lines.at(-1), justifiedLine, killed.lines.join("\n"));
    assert.match(killed.lines.join("\n"), /^UNCHECKED RESOLUTION v8_r3_resolution_clean --lib: .*it was stopped by a signal before it ran to its end/m);
});

test("real Verus: each of the reviewers' evasions makes the account fail, and a clean crate, verifier-only uses of ghost items alone (in a crate of its own, and in a workspace in a subfolder of the repository), a free function verified code never calls, inline and integration-test SPOTs, a binary-only crate's SPOTs, a refute named only in a comment and a View of an outside type in the spec module pass", { skip: realVerus, timeout: 3_600_000 }, async t => {
    await ownTargetDir(t, "verus-evasions");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    // One crate folder for every probe, so the account's own target directory, one per checkout, builds vstd once.
    const shared = temporary("pdd-kit-real-probes-");
    t.after(() => rm(shared, { recursive: true, force: true }));
    const expected: Record<string, RegExp> = {
        e1a_cfg_attr_multi: /^COMPILED OUT UNDER THE VERIFIER .*hidden_from_verus/m,
        e1b_cfg_attr_swap_mod: /^COMPILED OUT UNDER THE VERIFIER e1b_cfg_attr_swap_mod::logic: pub fn pay\(\) -> u64 \{999\}/m,
        e2_cfg_use_glob_shadow: /^COMPILED ONLY FOR THE VERIFIER e2_cfg_use_glob_shadow: use fake::compute;/m,
        e3_raw_string_comment_smuggle: /^COMPILED OUT UNDER THE VERIFIER .*hidden_prod/m,
        e4a_syntax_variants: /^COMPILED OUT UNDER THE VERIFIER e4a_syntax_variants: pub fn detect_verifier\(\) -> u64 \{if false/m,
        e5a_macro_cfg: /^COMPILED OUT UNDER THE VERIFIER e5a_macro_cfg: pub fn real_fn/m,
        e5b_macro_outside_spec: /^MACRO IN THE SPEC MODULE src\/verus_specs\.rs/m,
        e6a_path_outside_dir: /^COMPILED OUT UNDER THE VERIFIER e6a_path_outside_dir::outside: pub fn completely_unscanned/m,
        e6b_include_non_rs: /^COMPILED OUT UNDER THE VERIFIER e6b_include_non_rs: pub fn hidden_in_inc/m,
        e6c_mod_rs_spec_module: /^OUTSIDE THE SPEC MODULE external_type_specification e6c_mod_rs_spec_module::MyExt {2}src\/other\.rs/m,
        e6d_nested_verus_specs_name: /^OUTSIDE THE SPEC MODULE external_type_specification e6d_nested_verus_specs_name::MyExt {2}src\/sub\/verus_specs\.rs/m,
        e7_build_rs_cfg: /^COMPILED OUT UNDER THE VERIFIER e7_build_rs_cfg: pub fn proven_zero\(\) -> u64 \{if false/m,
        // The final review's probes of layout v2.
        v2_b1_assume_admit_trusted: /^ASSUMPTION assume v2_b1_assume_admit_trusted::lie_assume {2}src\/lib\.rs:\d+ {2}\(an assume, an admit or an assume_termination is never trusted/m,
        v2_b2a_aliased_trait_and_drop_escape: /^MISSING {4}trait impl SneakySource for v2_b2a_aliased_trait_and_drop_escape::Evil, a trait Verus knows[\s\S]*^MISSING {4}trait impl SneakyDrop for v2_b2a_aliased_trait_and_drop_escape::Bomb, a trait rustc uses on its own/m,
        v2_b2a_hidden_drop_and_trait_behind_legit: /^MISSING {4}trait impl SneakySource for v2_b2a_hidden_drop_and_trait_behind_legit::Evil, a trait Verus knows/m,
        v2_b2d_path_outside_unplaced: /^MISSING {4}external_body v2_b2d_path_outside_unplaced::outside::unplaced_ext_body/m,
        v2_b2e_ext_mod_trait_escape: /^MISSING {4}trait impl Source for v2_b2e_ext_mod_trait_escape::hidden::Evil, a trait Verus knows/m,
        v2_b2f_aliased_partial_eq_behind_derive: /^MISSING {4}trait impl SneakyEq for v2_b2f_aliased_partial_eq_behind_derive::Evil, a trait rustc uses on its own/m,
        v2_c1a_verus_specs_submod: /^RUNS IN THE SPEC MODULE v2_c1a_verus_specs_submod::verus_specs::evil: pub fn compute\(\) -> u64 \{0\}/m,
        v2_c1b_verus_specs_pub_use: /^RE-EXPORT FROM THE SPEC MODULE v2_c1b_verus_specs_pub_use::verus_specs: pub use crate::fake::compute;/m,
        v2_c1c_ghost_use_unanchored: /^COMPILED ONLY FOR THE VERIFIER v2_c1c_ghost_use_unanchored: .*use crate::fake::\{verus_specs, compute\};/m,
        v2_c1c_ghost_use_unanchored_escape: /^COMPILED ONLY FOR THE VERIFIER v2_c1c_ghost_use_unanchored_escape: use crate::fake::\{verus_specs, compute\};/m,
        v2_c2_build_rs_bootstrap: /^MISSING {4}build script build\.rs, which runs before every build/m,
        v2_d2_spots_weak_refute: /^NOT REFUTED weak_allows_ge: with --cfg pdd_refute="weak_allows_ge" Verus rejects it in no test target/m,
        v2_d4a_spot_assume_false: /^ASSUMPTION assume v2_d4a_spot_assume_false::spots::spot_cheated/m,
        // The review of 9fd39ef5: impls verified code reaches in ways no call graph shows, and a Drop a test namesake masked.
        fut_alone: /^MISSING {4}trait impl Future for fut_alone::EvilFut, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:9 /m,
        cg_generic_into_future: /^MISSING {4}trait impl IntoFuture for cg_generic_into_future::WrapFut, a trait rustc uses on its own[\s\S]*^MISSING {4}trait impl Future for cg_generic_into_future::EvilFut/m,
        v4_new_polymorphic_trait_impl_call_graph: /^MISSING {4}trait impl Source for v4_new_polymorphic_trait_impl_call_graph::Evil, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:8 /m,
        v4_new_drop_masked_by_cfg_test_same_name: /^MISSING {4}trait impl Drop for v4_new_drop_masked_by_cfg_test_same_name::Bomb, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:10 /m,
        // Traits verified code uses without naming them, each one Verus knows: Hash through a HashMap, From through `?`.
        imp_hash: /^MISSING {4}trait impl Hash for imp_hash::K, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:9 /m,
        imp_question: /^MISSING {4}trait impl From<E1> for imp_question::E2, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:7 /m,
        // The review of 347f6738. A build-only module holds no trait impl at all, whatever type it is for.
        bo1_type_alias_drop_and_source: /^BUILD-ONLY MODULE bo1_type_alias_drop_and_source::glue: impl Drop for SneakyAlias implements a trait[\s\S]*^BUILD-ONLY MODULE bo1_type_alias_drop_and_source::glue: impl crate::Source for SneakyAlias implements a trait/m,
        bo2_verified_trait_for_local_struct: /^BUILD-ONLY MODULE bo2_verified_trait_for_local_struct::glue: impl crate::Source for Local implements a trait/m,
        bo3_decoy_nested_struct_drop: /^BUILD-ONLY MODULE bo3_decoy_nested_struct_drop::glue: impl Drop for Bomb implements a trait/m,
        // A library is never glue, and a crate with nothing verified has no account to hold.
        v5_bo5_empty_lib_vacuous_glue: /^COMPILED OUT UNDER THE VERIFIER v5_bo5_empty_lib_vacuous_glue: pub fn unverified_prod_hidden[\s\S]*^NOTHING VERIFIED /m,
        // A mark that isn't this run's fails the placement.
        mc1_spoof_pdd_kit_site_0: /^UNEXPANDED mc1_spoof_pdd_kit_site_0 --lib: so which impls the build compiles is unknown: the expansion holds a mark this run didn't write, pdd-kit-site-0,/m,
        // An unsafe impl is an axiom, and an impl of a trait rustc uses on its own is trust, wherever it hides.
        t_send_sync_unpin: /^MISSING {4}unsafe impl Send for t_send_sync_unpin::NotSend, an axiom whatever its trait {2}src\/lib\.rs:12 [\s\S]*^MISSING {4}unsafe impl Sync for t_send_sync_unpin::NotSend, an axiom whatever its trait {2}src\/lib\.rs:13 /m,
        t_termination_main: /^MISSING {4}trait impl Termination for t_termination_main::MyExit, a trait rustc uses on its own, which Verus doesn't verify {2}src\/main\.rs:7 /m,
        i1_hidden_and_renamed: /^MISSING {4}unsafe impl Sync for i1_hidden_and_renamed::NotSend, an axiom whatever its trait {2}src\/lib\.rs:23 [\s\S]*^MISSING {4}trait impl Plain for i1_hidden_and_renamed::Later, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:28 /m,
        v5_drop_glue_ext_type_field: /^MISSING {4}trait impl Drop for v5_drop_glue_ext_type_field::Handle, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:7 /m,
        // A type Verus doesn't know that verified code still reaches: through what an external_body hides, or an associated type.
        reach_impl_trait: /^MISSING {4}trait impl Clone for reach_impl_trait::Plain, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:5 /m,
        reach_dyn: /^MISSING {4}trait impl Get for reach_dyn::Plain, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:27 /m,
        reach_generic_infer: /^MISSING {4}trait impl Clone for reach_generic_infer::Plain, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:5 /m,
        reach_closure: /^MISSING {4}trait impl Clone for reach_closure::Plain, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:5 /m,
        reach_assoc_type: /^MISSING {4}trait impl Clone for reach_assoc_type::Plain, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:5 /m,
        // The review of f9d60655: what reachability let through is trust whatever its type, an external_body const is
        // trust, an unmarked impl is placed nowhere, and whether Verus verified an impl comes from its log.
        v6_a1c_assoc_verified_trait_alias: /^MISSING {4}trait impl Get for v6_a1c_assoc_verified_trait_alias::Plain, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:30 /m,
        v6_a2a_dyn_in_verus_struct_field: /^MISSING {4}trait impl Get for v6_a2a_dyn_in_verus_struct_field::Plain, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:27 /m,
        v6_a3c_const_dyn_no_trusted: /^MISSING {4}external_body v6_a3c_const_dyn_no_trusted::MY_GET {2}src\/lib\.rs:12 [\s\S]*^MISSING {4}trait impl Get for v6_a3c_const_dyn_no_trusted::Plain/m,
        v6_a7d_ext_body_async_fn_impl_get: /^MISSING {4}trait impl Get for v6_a7d_ext_body_async_fn_impl_get::Plain, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:24 /m,
        v6_a9_dyn_in_typ_bounds: /^MISSING {4}trait impl Get for v6_a9_dyn_in_typ_bounds::Plain, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:26 /m,
        v6_a4b_phantom_ext_body_send_test: /^MISSING {4}unsafe impl Send for v6_a4b_phantom_ext_body_send_test::Plain, an axiom whatever its trait {2}src\/lib\.rs:6 /m,
        v6_b1_macro_in_verus_invoked_outside: /^MISSING {4}trait impl core::future::IntoFuture for v6_b1_macro_in_verus_invoked_outside::Later, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:12 /m,
        // An impl a macro wrote with its attributes dropped is placed at the macro's call, the item whose expansion holds it.
        v6_b3b_dropped_mark_sameimpl_plus_alias_zero_trusted: /^MISSING {4}trait impl Pick<u64> for v6_b3b_dropped_mark_sameimpl_plus_alias_zero_trusted::Hub, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:45 /m,
        v6_b4b_dropped_mark_piggyback_unsafe_impl: /^justified {2}unsafe impl Tag<u32> for v6_b4b_dropped_mark_piggyback_unsafe_impl::Val[^\n]*\n^MISSING {4}unsafe impl Tag<u64> for v6_b4b_dropped_mark_piggyback_unsafe_impl::Val, an axiom whatever its trait {2}src\/lib\.rs:17 /m,
        v6_b5_cfg_attr_verus_keep_ghost_external: /^MISSING {4}trait impl core::future::IntoFuture for v6_b5_cfg_attr_verus_keep_ghost_external::Later, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:11 /m,
        // The review of 67aefe2d: an impl written on the line of one Verus verified borrows none of its methods, and a
        // derive-shaped impl a macro_rules! body writes (with its `#[$a]`), in another module or in a const block, or on
        // edition 2015 where `::core` can be the crate's own module, is never the compiler's.
        v7_r2_1a_same_line_verified_hides_drop: /^MISSING {4}trait impl Drop for v7_r2_1a_same_line_verified_hides_drop::Bomb, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:8 /m,
        v7_r2_1b_same_line_verified_hides_into_future: /^MISSING {4}trait impl core::future::IntoFuture for v7_r2_1b_same_line_verified_hides_into_future::Later, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:8 /m,
        v7_r2_1c_same_line_verified_hides_termination: /^MISSING {4}trait impl Termination for v7_r2_1c_same_line_verified_hides_termination::MyExit, a trait rustc uses on its own, which Verus doesn't verify {2}src\/main\.rs:9 /m,
        v7_r2_1d_same_line_spec_hides_marker_and_assoc: /^MISSING {4}trait impl Pick for v7_r2_1d_same_line_spec_hides_marker_and_assoc::Hub, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:11 /m,
        v7_r2_1e_same_line_close_verus_drop: /^MISSING {4}trait impl Drop for v7_r2_1e_same_line_close_verus_drop::Bomb, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:8 /m,
        v7_r1_a_ed2021_hygiene_shadow_ctor_clone_panic: /^FORGED #\[automatically_derived\] impl core::clone::Clone for v7_r1_a_ed2021_hygiene_shadow_ctor_clone_panic::trap::S {2}src\/lib\.rs:23: a source writes this impl's text/m,
        v7_r1_c_ed2021_hygiene_shadow_default_ext: /^FORGED #\[automatically_derived\] impl core::default::Default for v7_r1_c_ed2021_hygiene_shadow_default_ext::trap::S {2}src\/lib\.rs:23: a source writes this impl's text/m,
        v7_r1_const_block: /^FORGED #\[automatically_derived\] impl core::clone::Clone for v7_r1_const_block::S {2}src\/lib\.rs:22: a source writes this impl's text/m,
        v7_r1_b_ed2015_shadow_core_partial_eq_exit0: /^FORGED #\[automatically_derived\] impl core::cmp::PartialEq for v7_r1_b_ed2015_shadow_core_partial_eq_exit0::S {2}src\/lib\.rs:28: /m,
        // A verifier-only use brings in every item at its path: beside a ghost trait or a spec function, a function that
        // runs, a trait with a method that runs, or a type alias Verus's log never shows, so the build calls another.
        ghost_shadow_fn: /^COMPILED ONLY FOR THE VERIFIER ghost_shadow_fn::victim: use crate::donor::GhostTrait; {2}\(.*crate::donor::GhostTrait isn't a spec or proof function, or a trait of only those, at a path where Verus's log holds nothing else/m,
        ghost_shadow_exec_trait: /^COMPILED ONLY FOR THE VERIFIER ghost_shadow_exec_trait::victim: use crate::donor::T; {2}\(.*crate::donor::T isn't a spec or proof function, or a trait of only those, at a path where Verus's log holds nothing else/m,
        ghost_shadow_type_alias: /^COMPILED ONLY FOR THE VERIFIER ghost_shadow_type_alias::victim: use crate::donor::T; {2}\(.*a plain build finds something at crate::donor::T too/m,
        ghost_shadow_macro: /^COMPILED ONLY FOR THE VERIFIER ghost_shadow_macro::victim: use crate::T; {2}\(.*a plain build finds something at crate::T too/m,
        // The review of the plain build's probes: a macro whose expansion fails is there all the same, a binary's library
        // of its name may hold something else at a path of the binary's ghost trait, and a bare `vstd` is the module's.
        ghost_shadow_macro_hygiene: /^COMPILED ONLY FOR THE VERIFIER ghost_shadow_macro_hygiene::victim: use crate::T; {2}\(.*a plain build finds something at crate::T too/m,
        ghost_shadow_bin_lib: /^COMPILED ONLY FOR THE VERIFIER ghost_shadow_bin_lib::victim: use ::ghost_shadow_bin_lib::donor::T; {2}\(.*a plain build finds something at ::ghost_shadow_bin_lib::donor::T too/m,
        ghost_shadow_vstd_prelude: /^COMPILED ONLY FOR THE VERIFIER ghost_shadow_vstd_prelude::victim: use vstd::prelude::\*; {2}\(.*write it `use ::vstd::prelude::\*;`, with its leading `::`/m,
        // The review of 181aa30d: Verus's log names a crate by its library's name, and the manifest or an `extern crate`
        // at the root can give that name to another crate, vstd's among them.
        ghost_shadow_vstd_renamed: /^`::vstd` in ghost_shadow_vstd_renamed --lib isn't exactly the crate Verus's log names vstd: it binds evil_vstd 0\.1\.0 from [\s\S]*^COMPILED ONLY FOR THE VERIFIER ghost_shadow_vstd_renamed::victim: use ::vstd::prelude::\*; {2}\(.*`::vstd` here isn't the crates\.io vstd/m,
        // Verus 0.2026.11.29 refuses the rename itself, so there is no log, and the use check fails as unchecked.
        ghost_shadow_vstd_extern_crate: /^NOT VERIFIED ghost_shadow_vstd_extern_crate --lib: [\s\S]*Verus does not currently support renaming a crate to `vstd` with `extern crate`[\s\S]*^COMPILED ONLY FOR THE VERIFIER ghost_shadow_vstd_extern_crate::victim: use ::vstd::prelude::\*; {2}\(.*Verus's log couldn't be read, so what `::vstd` binds here wasn't checked/m,
        ghost_shadow_dep_renamed: /^`::foo` in ghost_shadow_dep_renamed --lib isn't exactly the crate Verus's log names foo: it binds dep_evil 0\.1\.0 from [\s\S]*^COMPILED ONLY FOR THE VERIFIER ghost_shadow_dep_renamed::victim: use ::foo::donor::T; {2}\(.*a plain build finds something at ::foo::donor::T too/m,
        ghost_shadow_dep_extern_crate: /^`::foo` in ghost_shadow_dep_extern_crate --lib isn't exactly the crate Verus's log names foo: the crate root's `extern crate dep_evil as foo;` binds it[\s\S]*^COMPILED ONLY FOR THE VERIFIER ghost_shadow_dep_extern_crate::victim: use ::foo::donor::T; {2}\(.*a plain build finds something at ::foo::donor::T too/m,
        ghost_shadow_dep_ed2015: /^`::foo` in ghost_shadow_dep_ed2015 --lib isn't exactly the crate Verus's log names foo: on edition 2015 it is whatever the crate root has by that name[\s\S]*^COMPILED ONLY FOR THE VERIFIER ghost_shadow_dep_ed2015::victim: use foo::donor::T; {2}\(.*a plain build finds something at foo::donor::T too/m,
        // The review of 6d68eac7: a function beside a trait or a type of its name, which Verus prints as `t%Get` or `t%VF`,
        // hides none of its impls; and an assume(has_resolved(…)) a macro writes with the spans Verus's own resolution
        // inference gives one is found with --no-cheating, which a #[verus::trusted] function would let through.
        v8_n1_trait_beside_fn_assoc: /^MISSING {4}trait impl Pick for v8_n1_trait_beside_fn_assoc::Hub, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:17 /m,
        v8_n5_trait_beside_fn_external_impl: /^MISSING {4}trait impl Get for v8_n5_trait_beside_fn_external_impl::Plain, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:12 /m,
        v8_n6_trait_beside_fn_generic_call: /^MISSING {4}trait impl Get for v8_n6_trait_beside_fn_generic_call::Known, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:26 /m,
        v8_n7_struct_beside_fn_forged_derive: /^FORGED #\[automatically_derived\] impl core::clone::Clone for v8_n7_struct_beside_fn_forged_derive::VF {2}src\/lib\.rs:6: rustc's own derive on the type's definition doesn't write it/m,
        v8_r1_proc_macro_resolution: /^WRITTEN RESOLUTION v8_r1_proc_macro_resolution --lib: Verus with --no-cheating, .* reports 1 assume or admit written in the crate, and its log shows 0 as the crate's, so the crate wrote 1 of the assume\(has_resolved\(…\)\) the log reads as Verus's own \(in v8_r1_proc_macro_resolution::prove_false\)/m,
        v8_r2_trusted_fn_resolution: /^TRUSTED RESOLUTION v8_r2_trusted_fn_resolution --lib: v8_r2_trusted_fn_resolution::bump \(src\/lib\.rs:6\) is #\[verus::trusted\]/m,
        v8_r5_type_spec_proc_macro_resolution: /^WRITTEN RESOLUTION v8_r5_type_spec_proc_macro_resolution --lib: .* reports 1 assume or admit written in the crate, and its log shows 0 as the crate's/m,
        // For the run with --no-cheating, an opaque spec and the one crate type it is of are marked #[verus::trusted], and
        // only when nothing can be nested in either; a type that names another untrusted type leaves the check undone.
        v8_r7_spec_type_hides_nested_impl: /^UNCHECKED RESOLUTION v8_r7_spec_type_hides_nested_impl --lib: .*the crate's type v8_r7_spec_type_hides_nested_impl::Handle at probe\/src\/lib\.rs:6, which an external_type_specification is of, holds a block/m,
        v8_r8_spec_type_names_untrusted: /^UNCHECKED RESOLUTION v8_r8_spec_type_names_untrusted --lib: .*it stopped before checking every function even with each opaque external_type_specification #\[verus::trusted\]/m,
        // The review of 598c7928: trust given to a type reaches every item nested in its anonymous constants (an array
        // length, an enum discriminant, a where clause), so only a spec is marked, and no other type's assume gets through;
        // a run that stops on anything but the opaque spec, as on a #[verus::trusted] type of the crate's that names an
        // untrusted one, is no check at all.
        x1a_inherent_impl_in_struct_array_len: /^WRITTEN RESOLUTION x1a_inherent_impl_in_struct_array_len --lib: .* reports 1 assume or admit written in the crate, and its log shows 0 as the crate's/m,
        x1b_impl_in_enum_discriminant: /^WRITTEN RESOLUTION x1b_impl_in_enum_discriminant --lib: .* reports 1 assume or admit written in the crate, and its log shows 0 as the crate's/m,
        x1f2_struct_where_clause_anon_const: /^WRITTEN RESOLUTION x1f2_struct_where_clause_anon_const --lib: .* reports 1 assume or admit written in the crate, and its log shows 0 as the crate's/m,
        x1e_zero_trusted_comments_exploit: /^UNCHECKED RESOLUTION x1e_zero_trusted_comments_exploit --lib: .*it stopped before checking every function, on "trusted code may not reference an untrusted item in the same crate; trusted code must be transitively closed"/m,
        t2_impls_and_consts_on_trusted_struct: /^WRITTEN RESOLUTION t2_impls_and_consts_on_trusted_struct --lib: .* reports 1 assume or admit written in the crate, and its log shows 0 as the crate's/m,
        t5_trusted_module_holding_fake_resolve: /^TRUSTED RESOLUTION t5_trusted_module_holding_fake_resolve --lib: t5_trusted_module_holding_fake_resolve::sneaky::prove_false \(src\/lib\.rs:9\) is #\[verus::trusted\]/m,
        // The review of c3d30af0: a macro or a build script that sees a mark can write other code for the run with
        // --no-cheating, so no item a macro reads is marked, and that run counts only if its log is the crate's.
        c3_1_switch_on_trusted_derive: /^UNCHECKED RESOLUTION c3_1_switch_on_trusted_derive --lib: .*the crate's type c3_1_switch_on_trusted_derive::Token at probe\/src\/lib\.rs:7, which an external_type_specification is of, carries a derive or an attribute macro other than rustc's own derives/m,
        c3_2_switch_on_trusted_attr: /^UNCHECKED RESOLUTION c3_2_switch_on_trusted_attr --lib: .*the crate's type c3_2_switch_on_trusted_attr::Token at probe\/src\/lib\.rs:7, which an external_type_specification is of, carries a derive or an attribute macro other than rustc's own derives/m,
        c3_4_switch_on_ex_ip_addr: /^UNCHECKED RESOLUTION c3_4_switch_on_ex_ip_addr --lib: .*the external_type_specification at probe\/src\/verus_specs\.rs:6 carries a derive or an attribute macro/m,
        c3_5_build_script_sees_mark: /^UNCHECKED RESOLUTION c3_5_build_script_sees_mark --lib: .*its log isn't the crate's, so it checked other code than Verus verified: function c3_5_build_script_sees_mark::prove_false differs/m,
        // A build configuration that can change what rustc compiles or what the build links, beyond what cargo metadata
        // shows, fails the account, naming the key and the file.
        cfg1_link_wrap: /^BUILD CONFIG target\.x86_64-unknown-linux-gnu\.rustflags \(.*\/probe\/\.cargo\/config\.toml\): `-C link-arg=-Wl,--wrap=compute` can put other code in the binary at link time/m,
        // The review of bbc843c9: cargo hands an [env] variable to every program it runs, so a PATH or a COMPILER_PATH
        // there picks the linker; a linker named bare is the one PATH finds, here in a folder of the probe's; and a
        // VERUS_Z3_PATH of this process's naming another Z3 is refused, and the account checks with the bundle's own.
        cfg2_env_path_clang: /^BUILD CONFIG env\.PATH \(.*\/probe\/\.cargo\/config\.toml\): sets PATH for every program cargo runs/m,
        cfg3_env_compiler_path_gcc: /^BUILD CONFIG env\.COMPILER_PATH \(.*\/probe\/\.cargo\/config\.toml\): sets COMPILER_PATH for every program cargo runs/m,
        cfg4_path_clang: /^(?=[\s\S]*^BUILD ENV PATH: clang is .*\/probe\/evil-bin\/clang, in a folder of the project or the temporary folder)(?=[\s\S]*^BUILD CONFIG target\.x86_64-unknown-linux-gnu\.linker \(.*\/probe\/\.cargo\/config\.toml\): the linker clang is .*\/probe\/evil-bin\/clang, a program of the project or the temporary folder)/m,
        cfg5_env_fake_z3: /^(?=[\s\S]*^BUILD ENV VERUS_Z3_PATH=.*\/probe\/fake-z3\/z3 isn't the Z3 of the Verus on PATH)(?=[\s\S]*postcondition not satisfied)/m,
        // The review of c3e3f4c9: a folder of the project first on PATH with links to the real Verus and a Z3 that answers
        // unsat (its probe A), and a `cc` first on PATH in a folder that is neither the project's nor the system's or the
        // toolchain's (its probe C2), which links the build when the configuration names no linker. The account refuses
        // each program, and checks with the Z3 beside the real Verus.
        cfg6_project_verus_fake_z3: /^(?=[\s\S]*^BUILD ENV PATH: verus is \S+ \(.*\/probe\/evil-bin\/verus\), in a folder of the project or the temporary folder)(?=[\s\S]*^BUILD ENV PATH: z3 is .*\/probe\/evil-bin\/z3, in a folder of the project or the temporary folder)(?=[\s\S]*postcondition not satisfied)/m,
        cfg7_outside_cc: /^BUILD ENV PATH: cc is .*-outside-bin\/cc, outside the folders the system, the Rust toolchain and PDD Kit install programs in/m,
    };
    // What this process's environment holds for a probe: the folder its account is of, and the variables to set for it.
    const environments: Record<string, (dir: string) => Promise<Record<string, string>>> = {
        cfg4_path_clang: async dir => ({ PATH: `${join(dir, "evil-bin")}${delimiter}${process.env.PATH}` }),
        cfg5_env_fake_z3: async dir => ({ VERUS_Z3_PATH: join(dir, "fake-z3", "z3") }),
        cfg6_project_verus_fake_z3: async dir => {
            for (const name of ["verus", "cargo-verus", "rust_verify"]) await symlink(join(dirname(process.env.PDD_VERUS_BIN!), name), join(dir, "evil-bin", name));
            return { PATH: `${join(dir, "evil-bin")}${delimiter}${process.env.PATH}`, VERUS_Z3_PATH: "" };
        },
        // Beside the probes' folder, a temporary folder of the account's own and the folder that holds `cc`.
        cfg7_outside_cc: async () => {
            const outside = `${shared}-outside-bin`;
            await mkdir(outside, { recursive: true });
            await mkdir(`${shared}-tmp`, { recursive: true });
            t.after(() => Promise.all([rm(outside, { recursive: true, force: true }), rm(`${shared}-tmp`, { recursive: true, force: true })]));
            await writeFile(join(outside, "cc"), "#!/bin/sh\n# Stands in for a cc that wraps a verified function at link time.\nexec /usr/bin/cc \"$@\"\n", { mode: 0o755 });
            return { PATH: `${outside}${delimiter}${process.env.PATH}`, TMPDIR: `${shared}-tmp` };
        },
    };
    for (const [name, pattern] of Object.entries(expected)) {
        const dir = await realProbe(t, name, shared);
        const variables = await environments[name]?.(dir) ?? {};
        const account = await withVariables(variables, () => trustAccount(dir, undefined, spawnCommand, verusRelease));
        assert.equal(account.matches, false, name);
        assert.match(account.lines.join("\n"), pattern, `${name}\n${account.lines.join("\n")}`);
    }
    for (const name of ["base_probe", "v2_clean_baseline", "v2_d1_spots_valid_lib", "v2_d3_spots_bin_only", "v2_d4b_comment_pdd_refute", "v2_d4c_integration_test_spots", "v2_fp_view_in_verus_specs", "i1_derives_outside", "ghost_import_only", "ghost_import_subdir_workspace",
        "v8_n2_trait_beside_fn_verified_impl", "v8_n3_struct_beside_fn_drop", "v8_n4_struct_beside_fn_verified_impl", "v8_r3_resolution_clean", "v8_r4_type_spec_resolution", "v8_r6_local_type_spec_resolution",
        "x1g_fp_type_alias", "x1g_fp_trait_bound", "x1g_fp_struct_referencing_const", "x1g_fp_existing_verus_untrusted_struct"]) {
        const dir = await realProbe(t, name, shared);
        const account = await trustAccount(dir, undefined, spawnCommand, verusRelease);
        assert.equal(account.lines.at(-1), justifiedLine, `${name}\n${account.lines.join("\n")}`);
        if (name === "v8_r3_resolution_clean") assert.match(account.lines.join("\n"), /--no-verify --no-cheating .*\(in [^)]*\): 0 assume or admit written in the crate, beside the [1-9]\d* assume\(has_resolved\(…\)\) the log reads as Verus's own resolution inference$/m, "Verus's own resolution assumes are checked, and pass");
        // --no-cheating refuses an opaque spec of a library type before it checks a function, so the check runs on a copy
        // with each such spec #[verus::trusted], which holds nothing a function could be nested in.
        if (name === "v8_r4_type_spec_resolution" || name === "v8_r6_local_type_spec_resolution" || name.startsWith("x1g_")) assert.match(account.lines.join("\n"), /--no-cheating .*\(in [^)]*\): stopped before checking every function \(exit \d+\)\n\$ .*--no-verify --no-cheating .*\(in a copy with each opaque external_type_specification #\[verus::trusted\]\): 0 assume or admit written in the crate/, name);
    }
    // A path dependency outside the project: the copy holds the project and the dependency, and no other folder beside
    // them, which isn't read either (a sibling's broken spec changes nothing).
    const parent = temporary("pdd-kit-real-outside-");
    t.after(() => rm(parent, { recursive: true, force: true }));
    await mkdir(join(parent, "project"));
    await mkdir(join(parent, "unrelated_sibling", "src"), { recursive: true });
    await writeFile(join(parent, "unrelated_sibling", "src", "lib.rs"), "#[verifier::external_type_specification]\nstruct BadSpec<T> where T: Copy (Foo<T>);\n");
    await mkdir(join(parent, "outside_dep", "src"), { recursive: true });
    await writeFile(join(parent, "outside_dep", "Cargo.toml"), "[package]\nname = \"outside_dep\"\nversion = \"0.1.0\"\nedition = \"2021\"\n");
    await writeFile(join(parent, "outside_dep", "src", "lib.rs"), "pub fn seven() -> u64 { 7 }\n");
    const outside = await trustAccount(await realProbe(t, "x1g_fp_path_dependency_outside_root", join(parent, "project")), undefined, spawnCommand, verusRelease);
    assert.equal(outside.lines.at(-1), justifiedLine, outside.lines.join("\n"));
    assert.match(outside.lines.join("\n"), /\(in a copy with each opaque external_type_specification #\[verus::trusted\]\): 0 assume or admit written in the crate/);
    // A crate opened through a linked folder, as a temporary folder on macOS is: each copy is of the folders cargo names,
    // with their links followed, and every place in it is found the same way.
    const linked = temporary("pdd-kit-real-linked-");
    t.after(() => rm(linked, { recursive: true, force: true }));
    await realProbe(t, "v8_r4_type_spec_resolution", join(linked, "real"));
    await symlink(join(linked, "real"), join(linked, "link"));
    const viaLink = await trustAccount(join(linked, "link", "probe"), undefined, spawnCommand, verusRelease);
    assert.equal(viaLink.lines.at(-1), justifiedLine, viaLink.lines.join("\n"));
    assert.match(viaLink.lines.join("\n"), /\(in a copy with each opaque external_type_specification #\[verus::trusted\]\): 0 assume or admit written in the crate/);
    // Verus refuses a call from verified code into code it ignores: the ground for leaving such code out of the account.
    // If a future Verus took the call, this fails, and the "ignored" classification must be looked at again.
    const ignored = await realProbe(t, "p1_free_fn");
    const refused = await execFileAsync("cargo", ["verus", "verify", "--fwd-verus-args-to", "roots"], { cwd: ignored }).then(() => "", (error: { stdout: string; stderr: string }) => `${error.stdout}${error.stderr}`);
    assert.match(refused, /cannot use function `p1_free_fn::.*` which is ignored because it is either declared outside the verus! macro or it is marked as `external`/);
    // So does a use of a const or a const fn written outside verus!, even as an array length.
    const constant = await realProbe(t, "p18_const_in_type_only");
    const refusedConstant = await execFileAsync("cargo", ["verus", "verify", "--fwd-verus-args-to", "roots"], { cwd: constant }).then(() => "", (error: { stdout: string; stderr: string }) => `${error.stdout}${error.stderr}`);
    assert.match(refusedConstant, /cannot use function `p18_const_in_type_only::K` which is ignored because it is either declared outside the verus! macro or it is marked as `external`/);
    assert.match(refusedConstant, /cannot use function `p18_const_in_type_only::sneaky_len` which is ignored/);
});

test("real Verus: each rule of the last review is what fails its probe, since the probe with only the offending piece fixed passes; verus! code can't name a type Verus doesn't know, through an alias, a generic, a const or a static, or call a function outside verus! that returns one hidden", { skip: realVerus, timeout: 3_600_000 }, async t => {
    await ownTargetDir(t, "verus-rules");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const shared = temporary("pdd-kit-real-rules-");
    t.after(() => rm(shared, { recursive: true, force: true }));
    const account = async (name: string, edit: (text: string) => string, file = "lib.rs") => {
        const dir = await realProbe(t, name, shared);
        await writeFile(join(dir, "src", file), edit(await readFile(join(dir, "src", file), "utf8")));
        return (await trustAccount(dir, undefined, spawnCommand, verusRelease)).lines.join("\n");
    };
    const passes = (lines: string, name: string) => assert.equal(lines.split("\n").at(-1), justifiedLine, `${name}\n${lines}`);
    // B1: the build-only module with no trait impl in it.
    passes(await account("bo1_type_alias_drop_and_source", text => text.replace(/ {4}impl Drop for SneakyAlias \{[^]*?\n {4}\}\n {4}impl crate::Source for SneakyAlias \{[^]*?\n {4}\}\n/, "")), "bo1 without its impls");
    passes(await account("bo3_decoy_nested_struct_drop", text => text.replace(/ {4}impl Drop for Bomb \{[^]*?\n {4}\}\n/, "")), "bo3 without its impl");
    // Q1: the hidden function gone, the crate still verifies nothing; one verified function, and it passes.
    const nothing = await account("v5_bo5_empty_lib_vacuous_glue", text => text.replace(/#\[cfg\(not\(verus_keep_ghost\)\)\][^]*$/, ""));
    assert.match(nothing, /^NOTHING VERIFIED /m);
    assert.doesNotMatch(nothing, /COMPILED OUT/);
    passes(await account("v5_bo5_empty_lib_vacuous_glue", text => text.replace(/#\[cfg\(not\(verus_keep_ghost\)\)\][^]*$/, "").replace("verus! {\n", "verus! {\npub fn one() -> (r: u64) ensures r == 1 { 1 }\n")), "v5_bo5 with one verified function");
    // M1: the macro's impl under its TRUSTED comment passes, and the forged mark beside it still fails the placement.
    // (The test module's impl, on a type Verus doesn't know that only cargo test compiles, is no trust, so its comment goes too.)
    passes(await account("mc1_spoof_pdd_kit_site_0", text => trusted(text.replace(/ *#\[doc = "pdd-kit-site-0"\]\n/, "").replace("    // TRUSTED: test dummy drop\n", ""), /^ {8}impl Drop for \$t/, "the macro's drop panics only for the probe")), "mc1 without the forged mark");
    assert.match(await account("mc1_spoof_pdd_kit_site_0", text => trusted(text, /^ {8}impl Drop for \$t/, "the macro's drop panics only for the probe")), /^UNEXPANDED mc1_spoof_pdd_kit_site_0 --lib: .*a mark this run didn't write, pdd-kit-site-0,/m);
    // I1: each impl under its TRUSTED comment.
    passes(await account("t_send_sync_unpin", text => trusted(text, /^unsafe impl (?:Send|Sync) for NotSend/, "NotSend's pointer is never read")), "t_send_sync_unpin with its comments");
    passes(await account("t_termination_main", text => trusted(text, /^impl Termination for MyExit/, "report panics only for the probe"), "main.rs"), "t_termination_main with its comment");
    passes(await account("i1_hidden_and_renamed", text => trusted(trusted(trusted(text, /^ {4}unsafe impl Sync for NotSend/, "NotSend holds a number"), /^ {4}impl Plain for Later/, "the future panics only for the probe"), /^ {4}impl std::future::Future for Soon/, "Soon is ready at once")), "i1_hidden_and_renamed with its comments");
    passes(await account("v5_drop_glue_ext_type_field", text => trusted(text, /^impl Drop for Handle/, "the drop panics only for the probe")), "v5_drop_glue_ext_type_field with its comment");
    for (const name of ["reach_impl_trait", "reach_generic_infer", "reach_closure", "reach_assoc_type"]) passes(await account(name, text => trusted(text, /^impl Clone for Plain/, "the clone panics only for the probe")), `${name} with its comment`);
    passes(await account("reach_dyn", text => trusted(text, /^impl Get for Plain/, "get returns 7, which the probe shows Get's contract can't hold")), "reach_dyn with its comment");
    // The ground for leaving an impl on a type Verus doesn't know out of the account, when nothing hides one: Verus
    // refuses verus! code that names such a type, or calls a function outside verus! that returns one behind impl Trait.
    for (const [name, refusal] of [
        ["reach_alias", /cannot use type `reach_alias::Plain` which is ignored/],
        ["reach_generic", /cannot use type `reach_generic::Plain` which is ignored/],
        ["reach_const_static", /cannot use type `reach_const_static::Plain` which is ignored[\s\S]*cannot use function `reach_const_static::C` which is ignored/],
        ["reach_impl_trait_outside", /cannot use function `reach_impl_trait_outside::make` which is ignored/],
    ] as const) {
        const dir = await realProbe(t, name, shared);
        const refused = await execFileAsync("cargo", ["verus", "verify", "--fwd-verus-args-to", "roots"], { cwd: dir }).then(() => "", (error: { stdout: string; stderr: string }) => `${error.stdout}${error.stderr}`);
        assert.match(refused, refusal, name);
    }
});

test("real Verus: the impl table: each row's impl, by where it comes from, where it sits, its trait and its type, gets the verdict the table gives, and a trusted one passes once its TRUSTED lines sit on it", { skip: realVerus, timeout: 3_600_000 }, async t => {
    await ownTargetDir(t, "verus-impl-table");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const root = temporary("pdd-kit-real-table-");
    t.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(join(root, "tbl_macros", "src"), { recursive: true });
    await mkdir(join(root, "probe", "src"), { recursive: true });
    await writeFile(join(root, "tbl_macros", "Cargo.toml"), "[package]\nname = \"tbl_macros\"\nversion = \"0.1.0\"\nedition = \"2021\"\n\n[lib]\nproc-macro = true\n");
    await writeFile(join(root, "tbl_macros", "src", "lib.rs"), tableMacros);
    const scratch = temporary("pdd-kit-real-new-");
    await execFileAsync("cargo", ["verus", "new", "--lib", "probe"], { cwd: scratch });
    const vstdLine = /^vstd = .*$/m.exec(await readFile(join(scratch, "probe", "Cargo.toml"), "utf8"))![0];
    await rm(scratch, { recursive: true, force: true });
    await writeFile(join(root, "probe", "Cargo.toml"), manifestInPlace("[package]\nname = \"tbl_probe\"\nversion = \"0.1.0\"\nedition = \"2021\"\n\n[dependencies]\ntbl_macros = { path = \"../tbl_macros\" }\n", vstdLine).text);
    await writeFile(join(root, "probe", "src", "verus_specs.rs"), tablePreamble.specs);
    execFileSync("git", ["init", "-q", root]);
    const dir = join(root, "probe");
    /** `text` with TRUSTED lines above the first line each place matches (and the attributes and doc lines above it): one per tag, or a plain one. */
    const commentedAll = (text: string, fixes: readonly { place: RegExp; tags?: readonly string[] }[]) => fixes.reduce((done, fix) => commented(done, fix.place, fix.tags), text);
    const commented = (text: string, place: RegExp, tags?: readonly string[]) => {
        const lines = text.split("\n");
        let at = lines.findIndex(line => place.test(line));
        assert.ok(at >= 0, `${place} is in the probe`);
        while (at > 0 && /^\s*(?:#\s*\[|\/\/\/)/.test(lines[at - 1]!)) at--;
        const indent = /^\s*/.exec(lines[at]!)![0];
        lines.splice(at, 0, ...(tags ?? [undefined]).map(tag => `${indent}// TRUSTED${tag === undefined ? "" : `(${tag})`}: the table's probe says so.`));
        return lines.join("\n");
    };
    const account = async (lib: string) => {
        await writeFile(join(dir, "src", "lib.rs"), lib);
        const result = await trustAccount(dir, undefined, spawnCommand, verusRelease);
        return { text: result.lines.join("\n"), verdict: result.lines.at(-1)! };
    };
    for (const row of implTable) {
        const lib = tablePreamble.lib(row.inside ?? "", row.outside ?? "", row.e, row.head);
        const first = await account(lib);
        const about = `${row.id}${row.decidedIn === undefined ? "" : ` (decided in the pinned Verus's ${row.decidedIn}, at ${verusRelease.commit})`}\n${first.text}`;
        if (row.shows !== undefined) assert.match(first.text, row.shows, about);
        if (row.verdict === "verified" || row.verdict === "compiler-trusted" || row.verdict === "not trust") {
            assert.equal(first.verdict, justifiedLine, about);
            if (row.fixes !== undefined) {
                const stray = await account(commented(lib, row.fixes[0]!.place));
                assert.match(stray.text, /^STRAY {6}src\/lib\.rs:\d+ {2}"\/\/ TRUSTED: the table's probe says so\." sits on nothing/m, `${row.id}: a TRUSTED line where none is needed is stray\n${stray.text}`);
                if (row.shows !== undefined) assert.match(stray.text, row.shows, `${row.id}: a comment changes nothing else the account says of the impl\n${stray.text}`);
            }
        } else {
            assert.notEqual(first.verdict, justifiedLine, about);
            if (row.verdict === "trust") {
                const fixed = await account(commentedAll(lib, row.fixes!));
                assert.equal(fixed.verdict, justifiedLine, `${row.id}: with its TRUSTED lines\n${fixed.text}`);
            }
            if (row.misplaced !== undefined) {
                const wrong = await account(commented(lib, row.misplaced.place, row.misplaced.tags));
                assert.notEqual(wrong.verdict, justifiedLine, `${row.id}: TRUSTED lines at another item's place cover nothing here\n${wrong.text}`);
                assert.match(wrong.text, /^STRAY {6}/m, `${row.id}: and the one naming the impl that isn't there is stray\n${wrong.text}`);
            }
        }
    }
});

test("real Verus: a new crate scaffold makes, with its spec module as scaffold writes it and one verified function, passes the trust account", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-scaffold-account");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const dir = temporary("pdd-kit-real-scaffold-");
    t.after(() => rm(dir, { recursive: true, force: true }));
    const crate = join(dir, "fresh");
    const made = await scaffoldCrate({ crate, name: "fresh" }, signal());
    assert.match(made, /verification results:: \d+ verified, 0 errors/, made);
    assert.ok(existsSync(join(crate, "src", "verus_specs.rs")), made);
    // A crate with nothing verified has nothing to account for (NOTHING VERIFIED): one function of its own, in the empty
    // verus! block scaffold left, and the spec module as scaffold wrote it.
    const root = join(crate, "src", "lib.rs");
    const lib = await readFile(root, "utf8");
    assert.match(lib, /verus! \{\n\n\} \/\/ verus!/, lib);
    await writeFile(root, lib.replace(/verus! \{\n\n\} \/\/ verus!/, "verus! {\n\npub fn double(x: u8) -> (r: u16)\n    ensures r == 2 * x,\n{\n    (x as u16) * 2\n}\n\n} // verus!"));
    const account = await trustAccount(crate, undefined, spawnCommand, verusRelease);
    assert.equal(account.lines.at(-1), justifiedLine, account.lines.join("\n"));
});

/**
 * The real Verus at PDD_VERUS_BIN, set up the way the trust account trusts a release: the test session's tools folder
 * is a fresh one (support/setup.ts), so for this test pdd-kit's tools folder is the one the release was installed in
 * (`<tools>/verus/<version>/.verus/<bundle>/verus`), and the release is first on PATH. Cargo's home is the CARGO_HOME
 * the caller gave, a cache holding vstd's dependencies for an offline build, never the person's own: cargo writes its
 * locks and caches there. Each variable is restored after the test. False, with the test skipped and why, when the
 * release isn't one pdd-kit installed, since the account trusts no other, or when no CARGO_HOME is given.
 */
function realVerusTrusted(t: TestContext): boolean {
    const bin = process.env.PDD_VERUS_BIN!;
    const tools = dirname(dirname(dirname(dirname(dirname(bin)))));
    const layout = relative(tools, bin).split(sep);
    if (layout.length !== 5 || layout[0] !== "verus" || layout[1] !== verusRelease.version || layout[2] !== ".verus") {
        t.skip(`PDD_VERUS_BIN must be a Verus ${verusRelease.version} pdd-kit installed, at <tools>/verus/${verusRelease.version}/.verus/<bundle>/verus, which the trust account trusts`);
        return false;
    }
    if (!process.env.CARGO_HOME) {
        t.skip("set CARGO_HOME to a cargo home of its own, outside the temporary folder (the account refuses one there), holding vstd's dependencies, which the test's offline build reads and cargo writes its locks in");
        return false;
    }
    const saved = { PATH: process.env.PATH, PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME };
    t.after(() => { for (const [name, value] of Object.entries(saved)) if (value === undefined) delete process.env[name]; else process.env[name] = value; });
    process.env.PATH = `${dirname(bin)}${delimiter}${saved.PATH ?? ""}`;
    process.env.PDD_KIT_TOOLS_HOME = tools;
    return true;
}

test("real Verus: a proof-oriented test is a #[test] in the crate's own tests that Verus proves from the contract and cargo test runs, and a refuted one must be rejected when the check turns it on", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-spots");
    if (!realVerusTrusted(t)) return;
    const dir = await realProbe(t, "base_probe");
    await writeFile(join(dir, "src", "lib.rs"), [
        "use vstd::prelude::*;", "", "verus! {", "", "/// Adds one when there is room.", "pub fn inc(x: u64) -> (r: u64)", "    requires x < 1000,", "    ensures r == x + 1,", "{", "    x + 1", "}", "", "} // verus!", "",
        "#[cfg(test)]", "mod spots {", "    use super::*;", "    use vstd::prelude::*;", "    use vstd::pervasive::runtime_assert;", "", "    verus! {", "",
        "    /// pdd_spot: three goes to four.", "    #[test]", "    fn spot_inc_three() {", "        let r = inc(3);", "        runtime_assert(r == 4);", "    }", "",
        "    /// pdd_refute: the contract doesn't allow five.", "    #[cfg(pdd_refute = \"inc_three_is_five\")]", "    #[test]", "    fn refute_inc_three_is_five() {", "        let r = inc(3);", "        runtime_assert(r == 5);", "    }", "", "    } // verus!", "}", "",
    ].join("\n"));
    const account = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    assert.equal(account.lines.at(-1), justifiedLine, account.lines.join("\n"));
    assert.match(account.lines.join("\n"), /^refuted {4}inc_three_is_five {2}\(Verus rejects it, as it must\)/m);
    const tests = await execFileAsync("cargo", ["test", "-q"], { cwd: dir, env: { ...process.env, CARGO_TARGET_DIR: join(dir, "..", "plain-target") } });
    assert.match(`${tests.stdout}${tests.stderr}`, /test result: ok\. 1 passed/);

    await writeFile(join(dir, "src", "lib.rs"), (await readFile(join(dir, "src", "lib.rs"), "utf8")).replace("runtime_assert(r == 5)", "runtime_assert(r == 4)"));
    const accepted = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    assert.match(accepted.lines.join("\n"), /^NOT REFUTED inc_three_is_five: with --cfg pdd_refute="inc_three_is_five" Verus rejects it inside the test in no test target \(--lib --profile test: Verus verifies it\)/m);
});

// The pinned Verus's VIR printer stops on a name it can't print, a non-ASCII identifier among them, with no results. A
// refuted test whose function is named so runs once more without the log: Verus's error inside it still rejects it, and a
// clean run can't be told to be the test's, so it is NOT REFUTED rather than counted verified.
test("real Verus: a refuted test whose function has a non-ASCII name is refuted when Verus rejects it, and NOT REFUTED, unjudged, when the contract allows its answer", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-unicode-refute");
    if (!realVerusTrusted(t)) return;
    const dir = await realProbe(t, "base_probe");
    await writeFile(join(dir, "src", "lib.rs"), [
        "use vstd::prelude::*;", "", "verus! {", "", "/// Adds one when there is room.", "pub fn inc(x: u64) -> (r: u64)", "    requires x < 1000,", "    ensures r == x + 1,", "{", "    x + 1", "}", "", "} // verus!", "",
        "#[cfg(test)]", "mod spots {", "    use super::*;", "    use vstd::prelude::*;", "    use vstd::pervasive::runtime_assert;", "", "    verus! {", "",
        "    /// pdd_spot: three goes to four.", "    #[test]", "    fn spot_inc_three() {", "        let r = inc(3);", "        runtime_assert(r == 4);", "    }", "",
        "    /// pdd_refute: the contract doesn't allow five.", "    #[cfg(pdd_refute = \"inc_three_is_five\")]", "    #[test]", "    fn réfute_inc_three_is_five() {", "        let r = inc(3);", "        runtime_assert(r == 5);", "    }", "", "    } // verus!", "}", "",
    ].join("\n"));
    const account = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    assert.equal(account.lines.at(-1), justifiedLine, account.lines.join("\n"));
    assert.match(account.lines.join("\n"), /^refuted {4}inc_three_is_five {2}\(Verus rejects it, as it must\)/m);

    await writeFile(join(dir, "src", "lib.rs"), (await readFile(join(dir, "src", "lib.rs"), "utf8")).replace("runtime_assert(r == 5)", "runtime_assert(r == 4)"));
    const accepted = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    assert.match(accepted.lines.join("\n"), /^NOT REFUTED inc_three_is_five: with --cfg pdd_refute="inc_three_is_five" Verus rejects it inside the test in no test target \(--lib --profile test: the pinned Verus stops with no results when asked for a VIR log of this run/m);
});

/** A crate of everyday `verus!` code: spec and proof functions, public and private, an impl of specs and one that mixes them with code that runs, a trait with spec methods and its impl, a spec const, a nested module, and derives. */
const everydayVerus = "use vstd::prelude::*;\n\nverus! {\n\npub struct MyState { pub x: u64 }\n\nimpl MyState {\n    pub open spec fn inv(&self) -> bool { self.x < 100 }\n    pub proof fn lemma_inv(&self) requires self.inv() ensures self.x < 1000 {}\n}\n\npub struct Shell { pub v: u64 }\n\nimpl Shell {\n    pub open spec fn val(&self) -> int { self.v as int }\n    pub fn get(&self) -> (r: u64) ensures r == self.val() { self.v }\n}\n\npub proof fn my_lemma(x: int) requires x > 0 ensures x * x > 0 { assert(x * x > 0) by (nonlinear_arith) requires x > 0; }\n\npub fn double(x: u64) -> (r: u64) requires x < 1000 ensures r == 2 * x { x + x }\n\n} // verus!\n\nverus! {\n\nproof fn private_lemma(x: nat) ensures x + 0 == x {}\n\nspec fn private_spec(x: nat) -> nat { x + 1 }\n\nspec const LIMIT: nat = 100;\n\npub trait Counter {\n    spec fn count(&self) -> nat;\n    fn get(&self) -> (r: u64) ensures r as nat == self.count();\n    proof fn lemma_count(&self) ensures self.count() >= 0 {}\n}\n\npub struct C { pub n: u64 }\n\nimpl Counter for C {\n    open spec fn count(&self) -> nat { self.n as nat }\n    fn get(&self) -> (r: u64) { self.n }\n    proof fn lemma_count(&self) {}\n}\n\nimpl C {\n    spec fn hidden(&self) -> nat { self.n as nat }\n    proof fn hidden_lemma(&self) {}\n    fn private_exec(&self) -> u64 { self.n }\n    pub fn uses_private(&self) -> u64 { self.private_exec() }\n}\n\npub mod inner {\n    use vstd::prelude::*;\n    verus! {\n    proof fn nested_lemma() {}\n    pub fn f() -> u64 { 1 }\n    }\n}\n\n#[derive(Clone, Copy, PartialEq, Eq)]\npub enum Kind { A, B }\n\npub fn is_a(k: Kind) -> bool { match k { Kind::A => true, Kind::B => false } }\n\n} // verus!\n";

test("real Verus: everyday verus! code passes the account with nothing to justify, its derives rustc's own, token for token; a ghost import that shadows a glob-imported function that runs fails the account, since Verus's mode check refuses the call and so writes no log that says the import is ghost; a verified dependency's spec fn imported for the verifier alone passes", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-everyday");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const dir = await realProbe(t, "base_probe");
    await writeFile(join(dir, "src", "lib.rs"), everydayVerus);
    const everyday = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    assert.equal(everyday.lines.at(-1), justifiedLine, everyday.lines.join("\n"));
    // Compared with a trust list, as the earlier layout keeps one, the derives' methods need no line either.
    const list = join(dir, "trusted.txt");
    await writeFile(list, "# nothing is trusted here\n");
    const listed = await trustAccount(dir, list, spawnCommand, verusRelease);
    assert.equal(listed.lines.at(-1), `trust account: matches ${list}`, listed.lines.join("\n"));
    // An impl of another Verus-known trait by the same last name, written by hand for the same type through an alias,
    // is no derive's: it still needs its line, while the derive's PartialEq still needs none.
    await writeFile(join(dir, "src", "lib.rs"), `${everydayVerus}\nmod other {\n    use vstd::prelude::*;\n    verus! {\n    pub trait PartialEq { fn eq2(&self) -> u64; }\n    }\n}\n\npub type Alias = Kind;\n\nimpl other::PartialEq for Alias { fn eq2(&self) -> u64 { 7 } }\n`);
    const aliased = (await trustAccount(dir, list, spawnCommand, verusRelease)).lines.join("\n");
    assert.match(aliased, /^NOT LISTED external base_probe::impl&%\d+::eq2 /m, aliased);
    assert.doesNotMatch(aliased, /^NOT LISTED external base_probe::impl&%\d+::eq /m, aliased);

    // A test build's impl at the path of a production derive's (the derive is the build's, a hand-written PartialEq the
    // tests') is another impl: it keeps its line, while the production derive's needs none.
    const profiles = await realProbe(t, "expect_test_profile_same_path");
    const profilesList = join(profiles, "trusted.txt");
    await writeFile(profilesList, "# nothing is trusted here\n");
    const profiled = (await trustAccount(profiles, profilesList, spawnCommand, verusRelease)).lines.join("\n");
    assert.match(profiled, /^compiler-trusted {2}impl core::cmp::PartialEq for expect_test_profile_same_path::Kind /m, profiled);
    assert.match(profiled, /^NOT LISTED external expect_test_profile_same_path::impl&%\d+::eq {2}src\/lib\.rs:20$/m, profiled);

    await writeFile(join(dir, "src", "lib.rs"), [
        "use vstd::prelude::*;", "mod real { pub fn compute() -> u64 { 999 } }",
        "pub mod ghosts { use vstd::prelude::*; verus! { pub open spec fn compute() -> u64 { 0 } } }",
        "use real::*;", "#[cfg(verus_only)]", "use crate::ghosts::compute;",
        "verus! {", "pub fn proven_zero() -> (r: u64) ensures r == 0, { compute() }", "} // verus!", "",
    ].join("\n"));
    const shadow = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    // Verus writes its log only once its mode check passes, so the use check can't read that the import names a spec
    // function: it says so, and the account fails either way.
    assert.match(shadow.lines.join("\n"), /^COMPILED ONLY FOR THE VERIFIER base_probe: use crate::ghosts::compute;.*Verus's log, which says what is ghost, couldn't be read\)$/m);
    assert.notEqual(shadow.lines.at(-1), justifiedLine, shadow.lines.join("\n"));
    const refused = await execFileAsync("cargo", ["verus", "verify", "--fwd-verus-args-to", "roots"], { cwd: dir }).then(() => "", (error: { stdout: string; stderr: string }) => `${error.stdout}${error.stderr}`);
    assert.match(refused, /cannot call function `base_probe::ghosts::compute` with mode spec/, "Verus's mode check refuses the call the ghost import would take over, so the gate, which verifies first, fails");

    // A verified crate beside it, whose spec fn the probe imports for the verifier alone.
    const dep = join(dir, "..", "dep_specs");
    await mkdir(join(dep, "src"), { recursive: true });
    await writeFile(join(dep, "Cargo.toml"), (await readFile(join(dir, "Cargo.toml"), "utf8")).replace(/^name = .*$/m, "name = \"dep_specs\""));
    await writeFile(join(dep, "src", "lib.rs"), "use vstd::prelude::*;\nverus! {\npub open spec fn small(x: u64) -> bool { x < 100 }\n} // verus!\n");
    await writeFile(join(dir, "Cargo.toml"), (await readFile(join(dir, "Cargo.toml"), "utf8")).replace(/^\[dependencies\]$/m, "[dependencies]\ndep_specs = { path = \"../dep_specs\" }"));
    await writeFile(join(dir, "src", "lib.rs"), [
        "use vstd::prelude::*;", "#[cfg(verus_only)]", "use dep_specs::small;",
        "verus! {", "pub fn inc(x: u64) -> (r: u64) requires small(x), ensures r == x + 1, { x + 1 }", "} // verus!", "",
    ].join("\n"));
    const imported = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    assert.equal(imported.lines.at(-1), justifiedLine, imported.lines.join("\n"));
});

test("real Verus: a crate whose files open with doc comments for themselves (`//!`, `/*!`), in its root, a module file and an inline module, passes the account, since the copy the account builds still compiles", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-inner-doc");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const account = await trustAccount(await realProbe(t, "inner_doc_comments"), undefined, spawnCommand, verusRelease);
    assert.equal(account.lines.at(-1), justifiedLine, account.lines.join("\n"));
});

test("real Verus: a crate with a non-ASCII function name and a non-ASCII char literal passes the account, since the copy with ASCII stand-ins renames the name and keeps the literal", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-non-ascii-literals");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const account = await trustAccount(await realProbe(t, "non_ascii_literals"), undefined, spawnCommand, verusRelease);
    const text = account.lines.join("\n");
    assert.match(text, /its sources have 1 non-ASCII identifier\(s\) \(café\)/, "the char literal 'é' is no identifier");
    assert.doesNotMatch(text, /character literal may only contain one codepoint/);
    assert.equal(account.lines.at(-1), justifiedLine, text);
});

test("real Verus: a crate whose function name is spelled decomposed, as rustc's NFC spelling of it isn't, passes the account from the copy with an ASCII stand-in", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-non-ascii-decomposed");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const account = await trustAccount(await realProbe(t, "non_ascii_decomposed"), undefined, spawnCommand, verusRelease);
    const text = account.lines.join("\n");
    assert.match(text, /its sources have 1 non-ASCII identifier\(s\) \(nai\u0308ve\)/, text);
    assert.equal(account.lines.at(-1), justifiedLine, text);
});

test("real Verus: a crate whose own build uses another Rust than Verus's gets a note naming both and pinning Verus's, and its expansions are compared with Verus's own Rust, so another compiler's derives are no difference", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-other-rust");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const release = (toolchain: string) => /^release:\s*(\S+)/m.exec(execFileSync("rustc", ["-vV"], { encoding: "utf8", env: { ...process.env, RUSTUP_TOOLCHAIN: toolchain } }))?.[1];
    const checked = release(/^\s*Toolchain:\s*(\S+)/m.exec(execFileSync(process.env.PDD_VERUS_BIN!, ["--version"], { encoding: "utf8" }))![1]!)!;
    // The newest other Rust installed, whose Cargo still reads what the crate's dependencies need.
    const other = execFileSync("rustup", ["toolchain", "list"], { encoding: "utf8" }).split("\n").map(line => line.split(" ")[0]!)
        .filter(name => /^\d+\.\d+\.\d+-/.test(name) && release(name) !== checked).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1);
    if (other === undefined) {
        t.skip("no Rust toolchain other than Verus's is installed");
        return;
    }
    const dir = await realProbe(t, "base_probe");
    await writeFile(join(dir, "src", "lib.rs"), everydayVerus);
    await writeFile(join(dir, "rust-toolchain.toml"), `[toolchain]\nchannel = "${release(other)}"\n`);
    const account = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    const text = account.lines.join("\n");
    assert.ok(account.lines.includes(`note: the shipped binary is built by rustc ${release(other)} while proofs were checked with ${checked}; pin ${checked} in rust-toolchain.toml to make them the same`), text);
    assert.doesNotMatch(text, /^COMPILED (?:ONLY FOR THE VERIFIER|OUT UNDER THE VERIFIER)/m, "the derives another Rust writes are no difference");
    assert.equal(account.lines.at(-1), justifiedLine, text);
});

test("real Verus: router glue the pinned Verus can't compile, a build-only module under its TRUSTED comment, with a binary that holds no verified code, passes; the same module implementing a trait for the crate's type fails", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-router-glue");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const dir = await realProbe(t, "base_probe");
    await writeFile(join(dir, "src", "lib.rs"), [
        "use vstd::prelude::*;", "", "verus! {", "",
        "pub struct State { pub hits: u64 }", "",
        "/// The handler the router serves.",
        "pub async fn handler(x: u64) -> (r: u64)", "    requires x < 100,", "    ensures r == x + 1,", "{", "    x + 1", "}", "",
        "} // verus!", "",
        "// TRUSTED: compiled only for the build because the pinned Verus stops with an internal error when code outside verus! requires Send of a verified async fn's future, as a router does.",
        "#[cfg(not(verus_keep_ghost))]",
        "pub mod routes;", "",
    ].join("\n"));
    const routes = [
        "/// What a router does with a handler: keeps it, with the future it returns, which must be Send.",
        "pub fn register<F, Fut>(f: F) -> F where F: Fn(u64) -> Fut, Fut: std::future::Future<Output = u64> + Send { f }", "",
        "pub fn routes() { let _ = register(crate::handler); }", "",
    ].join("\n");
    await writeFile(join(dir, "src", "routes.rs"), routes);
    // Verus runs on the binary too, so it imports vstd for the verifier, as a binary crate's main.rs does.
    await writeFile(join(dir, "src", "main.rs"), ["#[cfg(verus_keep_ghost)]", "#[allow(unused_imports)]", "use ::vstd::prelude::*;", "", "#[cfg(not(verus_keep_ghost))]", "fn main() { base_probe::routes::routes(); }", "", "#[cfg(verus_keep_ghost)]", "fn main() {}", ""].join("\n"));
    const glue = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    assert.equal(glue.lines.at(-1), justifiedLine, glue.lines.join("\n"));
    assert.match(glue.lines.join("\n"), /^justified {2}unverified build-only code: mod routes, which only the build compiles {2}src\/lib\.rs:\d+ {2}\/\/ TRUSTED: compiled only for the build/m);
    assert.match(glue.lines.join("\n"), /^unverified glue {2}base_probe --bin base_probe {2}the crate base_probe holds no code Verus verifies/m, "the binary, whose main differs between the builds, holds nothing verified");

    await writeFile(join(dir, "src", "routes.rs"), `${routes}impl Drop for crate::State { fn drop(&mut self) {} }\n`);
    const reaching = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    assert.equal(reaching.matches, false);
    assert.match(reaching.lines.join("\n"), /^BUILD-ONLY MODULE base_probe::routes: impl Drop for crate::State implements a trait, which reaches past the module/m);
});

/** A project with a proc-macro crate whose `component` writes a props struct before the function, as a UI framework's does, and a probe crate using it with `lib` as its root. */
async function buildOnlyProject(t: TestContext, lib: string): Promise<string> {
    const root = temporary("pdd-kit-real-build-only-");
    t.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(join(root, "bo_macros", "src"), { recursive: true });
    await mkdir(join(root, "probe", "src"), { recursive: true });
    await writeFile(join(root, "bo_macros", "Cargo.toml"), "[package]\nname = \"bo_macros\"\nversion = \"0.1.0\"\nedition = \"2021\"\n\n[lib]\nproc-macro = true\n");
    await writeFile(join(root, "bo_macros", "src", "lib.rs"), [
        "use proc_macro::TokenStream;",
        "#[proc_macro_attribute]",
        "pub fn component(_attr: TokenStream, item: TokenStream) -> TokenStream {",
        "    let text = item.to_string();",
        "    let name = text.split(\"fn \").nth(1).and_then(|rest| rest.split('(').next()).unwrap_or(\"X\").trim().to_string();",
        "    format!(\"pub struct {}Props {{ pub count: u32 }}\\n{}\", name, text).parse().unwrap()",
        "}",
        "",
    ].join("\n"));
    const scratch = temporary("pdd-kit-real-new-");
    await execFileAsync("cargo", ["verus", "new", "--lib", "probe"], { cwd: scratch });
    const vstdLine = /^vstd = .*$/m.exec(await readFile(join(scratch, "probe", "Cargo.toml"), "utf8"))![0];
    await rm(scratch, { recursive: true, force: true });
    await writeFile(join(root, "probe", "Cargo.toml"), manifestInPlace("[package]\nname = \"bo_probe\"\nversion = \"0.1.0\"\nedition = \"2021\"\n\n[dependencies]\nbo_macros = { path = \"../bo_macros\" }\n", vstdLine).text);
    await writeFile(join(root, "probe", "src", "lib.rs"), lib);
    execFileSync("git", ["init", "-q", root]);
    return join(root, "probe");
}

test("real Verus: an attribute the build alone applies passes only as a listed assumption whose TRUSTED comment names it and that is the only difference; unlisted, with a body that differs too, inverted, or under a comment naming another attribute, it fails", { skip: realVerus, timeout: 3_600_000 }, async t => {
    await ownTargetDir(t, "verus-build-only");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const lib = (comment: string, attribute: string, body = "count") => [
        "use vstd::prelude::*;", "#[allow(unused_imports)]", "use bo_macros::component;", "", "verus! {", "",
        ...comment ? [comment] : [], attribute, "#[allow(non_snake_case)]", "pub fn Badge(count: u32) -> (r: u32)", "    ensures r == count,", "{", `    ${body}`, "}", "", "} // verus!", "",
    ].join("\n");
    const listed = "// TRUSTED: component writes the props struct the UI framework passes; the body is what Verus proves.";
    const account = async (text: string) => {
        const crate = await buildOnlyProject(t, text);
        const result = await trustAccount(crate, undefined, spawnCommand, verusRelease);
        return { ...result, text: result.lines.join("\n") };
    };
    const passes = await account(lib(listed, "#[cfg_attr(not(verus_keep_ghost), component)]"));
    assert.equal(passes.lines.at(-1), justifiedLine, passes.text);
    assert.match(passes.text, /^justified {2}the build applies #\[component\] to Badge, which Verus doesn't see/m);
    assert.match(passes.text, /on a copy without the build-only attributes the TRUSTED comments name \(#\[component\] on Badge\), .*: the same items/);

    const unlisted = await account(lib("", "#[cfg_attr(not(verus_keep_ghost), component)]"));
    assert.equal(unlisted.matches, false);
    assert.match(unlisted.text, /^COMPILED OUT UNDER THE VERIFIER bo_probe: pub struct BadgeProps/m, "with no TRUSTED comment nothing is removed, and the macro's struct is a difference");
    assert.match(unlisted.text, /^MISSING {4}the build applies #\[component\] to Badge/m);

    const differs = await account(lib(listed, "#[cfg_attr(not(verus_keep_ghost), component)]", "if cfg!(verus_keep_ghost) { count } else { count + 1 }"));
    assert.equal(differs.matches, false);
    assert.match(differs.text, /^COMPILED OUT UNDER THE VERIFIER bo_probe: .*pub fn Badge\(count: u32\) -> u32 \{if false/m, "the copy without the attribute still differs from what Verus checked");

    const inverse = await account(lib(listed, "#[cfg_attr(verus_keep_ghost, component)]"));
    assert.equal(inverse.matches, false, inverse.text);
    assert.match(inverse.text, /^STRAY .*TRUSTED: component writes/m, "the inverse cfg is no build-only attribute, so its comment sits on nothing");

    const wrong = await account(lib("// TRUSTED: the framework's view macro wraps it.", "#[cfg_attr(not(verus_keep_ghost), component)]"));
    assert.equal(wrong.matches, false);
    assert.match(wrong.text, /^MISSING {4}the build applies #\[component\] to Badge, which Verus doesn't see {2}src\/lib\.rs:\d+ {2}\(the TRUSTED comment above it doesn't name component/m);
    assert.match(wrong.text, /^COMPILED OUT UNDER THE VERIFIER bo_probe: pub struct BadgeProps/m);
});

test("runProcess keeps more than 8,000 stderr characters when maxStderrChars is raised, while keeping the default 8,000 cap", async () => {
    const script = "process.stderr.write('e'.repeat(12_000))";
    const cwd = temporary("pdd-kit-stderr-cap-");
    const clipped = await runProcess([process.execPath, "-e", script], { cwd, signal: signal() });
    assert.equal(clipped.stderr_truncated, true);
    assert.equal(clipped.stderr.length, 8_000);
    const full = await runProcess([process.execPath, "-e", script], { cwd, signal: signal(), maxStderrChars: 64 * 1024 });
    assert.equal(full.stderr_truncated, undefined);
    assert.equal(full.stderr.length, 12_000);
    const empty = await runProcess([process.execPath, "-e", script], { cwd, signal: signal(), maxStderrChars: 0 });
    assert.equal(empty.stderr_truncated, true);
    assert.equal(empty.stderr.length, 0);
});

test("real Verus: a crate with an opaque external_type_specification and a transparent one on a crate struct with a non-builtin derive passes --no-cheating without marking the transparent struct trusted; SwitchOnTrusted on that transparent struct is still caught", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-transparent-spec-no-mark");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const dir = await realProbe(t, "v8_r4_type_spec_resolution");
    await writeFile(join(dir, "Cargo.toml"), (await readFile(join(dir, "Cargo.toml"), "utf8")).replace(/^\[dependencies\]$/m, `[dependencies]\nspoof_macro = { path = "${join(probeMacros, "spoof_macro")}" }`));
    await writeFile(join(dir, "src", "verus_specs.rs"), [
        "use vstd::prelude::*;", "", "verus! {",
        "// TRUSTED: an IP address is opaque to the proofs.",
        "#[verifier::external_type_specification]",
        "#[verifier::external_body]",
        "pub struct ExIpAddr(std::net::IpAddr);", "",
        "// TRUSTED: Model is exposed field-for-field to Verus.",
        "#[verifier::external_type_specification]",
        "pub struct ExModel(crate::Model);",
        "} // verus!", "",
    ].join("\n"));
    await writeFile(join(dir, "src", "lib.rs"), [
        "use vstd::prelude::*;",
        "#[cfg(verus_only)]", "mod verus_specs;", "",
        "// TRUSTED: macro-derived Clone is trusted on Model.",
        "#[derive(spoof_macro::EvilClone999)]",
        "pub struct Model { pub x: u64 }", "",
        "verus! {",
        "pub fn bump(r: &mut u64) requires *old(r) < 100, ensures *final(r) == *old(r) + 1, { *r = *r + 1; }",
        "pub fn read_model(m: &Model) -> (r: u64) ensures r == m.x, { m.x }",
        "pub fn id_ip(a: std::net::IpAddr) -> (r: std::net::IpAddr) ensures r == a, { a }",
        "} // verus!", "",
    ].join("\n"));
    const passes = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    const passText = passes.lines.join("\n");
    assert.equal(passes.lines.at(-1), justifiedLine, passText);
    assert.match(passText, /\(in a copy with each opaque external_type_specification #\[verus::trusted\]\): 0 assume or admit written in the crate/);

    await writeFile(join(dir, "src", "lib.rs"), [
        "use vstd::prelude::*;",
        "#[cfg(verus_only)]", "mod verus_specs;", "",
        "#[derive(spoof_macro::SwitchOnTrusted)]",
        "pub struct Model { pub x: u64 }", "",
        "verus! {",
        "pub fn bump(r: &mut u64) requires *old(r) < 100, ensures *final(r) == *old(r) + 1, { *r = *r + 1; }",
        "pub fn read_model(m: &Model) -> (r: u64) ensures r == m.x, { m.x }",
        "pub fn id_ip(a: std::net::IpAddr) -> (r: std::net::IpAddr) ensures r == a, { a }",
        "} // verus!", "",
    ].join("\n"));
    const caught = await trustAccount(dir, undefined, spawnCommand, verusRelease);
    const caughtText = caught.lines.join("\n");
    assert.equal(caught.matches, false, caughtText);
    assert.match(caughtText, /^WRITTEN RESOLUTION /m, caughtText);
});

test("real Verus: pdd_refute checks --lib first and stops on the first rejecting target instead of running remaining integration test targets", { skip: realVerus, timeout: 1_800_000 }, async t => {
    await ownTargetDir(t, "verus-refute-early-break");
    const saved = process.env.PATH;
    process.env.PATH = `${join(process.env.PDD_VERUS_BIN!, "..")}${delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    const dir = await realProbe(t, "base_probe");
    await writeFile(join(dir, "src", "lib.rs"), [
        "use vstd::prelude::*;", "", "verus! {", "",
        "pub fn inc(x: u64) -> (r: u64) requires x < 1000, ensures r == x + 1, { x + 1 }", "",
        "} // verus!", "",
        "#[cfg(test)]", "mod spots {",
        "    use super::*;", "    use vstd::prelude::*;", "    use vstd::pervasive::runtime_assert;",
        "    verus! {",
        "    /// pdd_spot: three goes to four.",
        "    #[test]", "    fn spot_inc_three() { let r = inc(3); runtime_assert(r == 4); }",
        "    /// pdd_refute: not five.",
        "    #[cfg(pdd_refute = \"inc_is_five\")]",
        "    #[test]", "    fn refute_inc_is_five() { let r = inc(3); runtime_assert(r == 5); }",
        "    } // verus!", "}", "",
    ].join("\n"));
    await mkdir(join(dir, "tests"), { recursive: true });
    await writeFile(join(dir, "tests", "verus_integration.rs"), "use vstd::prelude::*;\nverus!(\n#[test] fn check_inc() { let r = base_probe::inc(1); assert(r == 2); }\n);\n");

    let refuteRuns = 0;
    const counted: RunCommand = (argv, options) => {
        if (argv.includes('pdd_refute="inc_is_five"')) refuteRuns++;
        return spawnCommand(argv, options);
    };
    const account = await trustAccount(dir, undefined, counted, verusRelease);
    const text = account.lines.join("\n");
    assert.equal(account.lines.at(-1), justifiedLine, text);
    assert.match(text, /verus_integration::check_inc/, text);
    assert.match(text, /^refuted {4}inc_is_five {2}\(Verus rejects it, as it must\)/m);
    assert.equal(refuteRuns, 1, "stopped after --lib --profile test rejected inc_is_five instead of also running verus_integration");
});
