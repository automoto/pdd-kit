import { test } from "node:test";
import assert from "node:assert/strict";

import { pinnedLeanChildEnvironment } from "../src/backends/lean-kit/elan.ts";
import { leanToolchainPin } from "../src/backends/lean-kit/pins.ts";
import { parseToolchain } from "../src/backends/lean-kit/toolchain.ts";
import { digitsEndOf, keptVariables, pathIndex, pinnedSettings, releaseNumberOf, replacedName, toolchainParts, toolchainTag } from "../src/backends/lean-kit/toolchain-rules.ts";
import { isFolderName } from "../src/backends/source.ts";

// The toolchain rules are proved on strings Lean can hold, which are well-formed text. These run them in Node, as
// pdd-kit runs them, on text that also holds astral characters, unpaired surrogates and characters whose upper case
// Node writes as ASCII, against each rule's contract written again in JavaScript and against the code they replaced.

const overrides = ["LAKE_OVERRIDE_LEAN", "LEAN", "LEAN_SYSROOT", "LAKE_HOME", "ELAN", "LEAN_CC", "LEAN_AR", "CURL"];

/** The code pinnedLeanChildEnvironment ran before the rules, as it was. */
function childEnvironmentBefore(env: NodeJS.ProcessEnv, pinned: { home: string; folder: string; bin: string; lean: string }, platform: NodeJS.Platform): NodeJS.ProcessEnv {
  const replaced = new Set<string>(["PATH", "ELAN_HOME", "ELAN_TOOLCHAIN", ...overrides]);
  const pathKey = Object.keys(env).find(key => key.toUpperCase() === "PATH") ?? "PATH";
  const path = [pinned.bin, ...env[pathKey] ? [env[pathKey]] : []].join(platform === "win32" ? ";" : ":");
  const kept = Object.fromEntries(Object.entries(env).filter(([key]) => !replaced.has(key.toUpperCase())));
  return { ...kept, [pathKey]: path, ELAN_HOME: pinned.home, ELAN_TOOLCHAIN: leanToolchainPin.toolchain, LAKE_OVERRIDE_LEAN: "false", LEAN: pinned.lean, LEAN_SYSROOT: pinned.folder, ELAN: "" };
}

/** The code parseToolchain ran before the rules, as it was. */
function parseToolchainBefore(toolchain: string): { repository: string; tag: string } | undefined {
  const text = toolchain.trim();
  const [repository, version] = text.includes(":") ? text.split(/:(.*)/s) as [string, string] : ["leanprover/lean4", text];
  const parts = repository.split("/");
  if (parts.length !== 2 || !parts.every(isFolderName)) return undefined;
  const release = /^v?(\d+\.\d+\.\d+(?:-rc\d+)?)$/.exec(version);
  const tag = release ? `v${release[1]}` : version;
  if (!isFolderName(tag) || /^(?:stable|nightly|beta)$/.test(tag)) return undefined;
  return { repository, tag };
}

// Names whose upper case Node writes as a name the rules drop: ı (dotless i) and ſ (long s) upper-case to I and S.
const names = ["PATH", "Path", "path", "ELAN_HOME", "Elan_Home", "elan_toolchain", "ELAN_TOOLCHAIN", ...overrides, "lake_override_lean",
  "Lake_Override_Lean", "LAKE_OVERRıDE_LEAN", "LEAN_ſYSROOT", "LEAN_CCX", "XLEAN", "LEAN ", "HOME", "KEPT", "😀", "\uD83D", "\uDE00", "PATH\uD83D", "é", "e\u0301", ""];
const values = ["", "/usr/bin:/bin", "C:\\Windows", "😀", "\uD83D", "x\uDE00y", "a;b:c"];

test("replacedName and keptVariables hold their contracts in Node on every name, in Node's upper case", () => {
  for (const name of names) {
    const upper = name.toUpperCase();
    assert.equal(replacedName(upper), upper === "PATH" || upper === "ELAN_HOME" || upper === "ELAN_TOOLCHAIN" || overrides.includes(upper), JSON.stringify(name));
  }
  const uppers = names.map(name => name.toUpperCase());
  const kept = keptVariables(uppers);
  assert.equal(kept.length, uppers.length);
  uppers.forEach((upper, at) => assert.equal(kept[at], !replacedName(upper), JSON.stringify(upper)));
  // Node upper-cases ı and ſ to I and S, so these spellings go, as they went before.
  assert.equal(keptVariables(["LAKE_OVERRıDE_LEAN".toUpperCase(), "LEAN_ſYSROOT".toUpperCase()]).some(Boolean), false);
});

test("pathIndex holds its contract in Node on every list of names", () => {
  const lists = [[], ...names.map(name => [name.toUpperCase()]), ...names.flatMap(a => names.map(b => [a.toUpperCase(), b.toUpperCase(), "PATH"]))];
  for (const uppers of lists) {
    const at = pathIndex(uppers);
    assert.ok(at <= uppers.length);
    if (at < uppers.length) assert.equal(uppers[at], "PATH");
    for (let k = 0; k < at; k++) assert.notEqual(uppers[k], "PATH");
  }
});

test("pinnedSettings holds its contract in Node on every PATH text", () => {
  for (const path of values) for (const windows of [false, true]) {
    const settings = pinnedSettings("Path", path, "B😀", "H\uD83D", "T", "L", "F", windows);
    assert.deepEqual(settings.map(({ name }) => name), ["Path", "ELAN_HOME", "ELAN_TOOLCHAIN", "LAKE_OVERRIDE_LEAN", "LEAN", "LEAN_SYSROOT", "ELAN"]);
    assert.deepEqual(settings.map(({ value }) => value), [path === "" ? "B😀" : `B😀${windows ? ";" : ":"}${path}`, "H\uD83D", "T", "false", "L", "F", ""]);
    for (const { name } of settings.slice(1)) assert.ok(replacedName(name), name);
  }
});

test("pinnedLeanChildEnvironment gives what the code it replaced gave, on every environment of these names and values", () => {
  const pinned = { home: "/elan", folder: "/elan/toolchains/t", bin: "/elan/toolchains/t/bin", lean: "/elan/toolchains/t/bin/lean" };
  const environments: NodeJS.ProcessEnv[] = [{}, { 1: "one", PATH: "/usr/bin", 0: "zero" }, { path: undefined, Path: "C:\\Windows" }];
  for (const a of names) for (const b of names) for (const value of values) environments.push({ [a]: value, KEPT: "yes", [b]: `${value}2` });
  for (const env of environments) for (const platform of ["linux", "win32"] as const) {
    const child = pinnedLeanChildEnvironment(env, pinned, platform);
    const before = childEnvironmentBefore(env, pinned, platform);
    assert.deepEqual(child, before, JSON.stringify(env));
    assert.deepEqual(Object.keys(child), Object.keys(before), JSON.stringify(env));
  }
});

test("digitsEndOf holds digitsEnd's contract in Node, and releaseNumberOf reads what the regular expression it replaced read", () => {
  const pieces = ["", "0", "4", "20", "007", ".", "-rc", "-rc2", "-RC2", "v", "a", "😀", "\uD83D", "\uDE00", "٣", "４", " ", "\n", ":", "/"];
  const texts = new Set<string>();
  for (const a of pieces) for (const b of pieces) for (const c of ["", ".", "4.", "4.20.", ".0"]) texts.add(a + c + b);
  for (const known of ["4.20.0", "4.20.0-rc2", "v4.34.0", "4.20", "4.20.0-rc", "4.20.0-rc2x", "4..0", ".4.20.0", "4.20.0.1", "10.200.3000", "4.20.0\n", "4.20.0-rc0", "٣.٣.٣"]) texts.add(known);
  const isDigitCode = (c: string) => c.length === 1 && c >= "0" && c <= "9";
  for (const t of texts) {
    for (let p = 0; p <= t.length + 1; p++) {
      const end = digitsEndOf(t, p);
      assert.ok(p <= end && (p > t.length || end <= t.length), JSON.stringify([t, p]));
      for (let k = p; k < end; k++) assert.ok(isDigitCode(t.slice(k, k + 1)), JSON.stringify([t, p]));
      if (end < t.length) assert.ok(!isDigitCode(t.slice(end, end + 1)), JSON.stringify([t, p]));
    }
    assert.equal(releaseNumberOf(t), /^\d+\.\d+\.\d+(?:-rc\d+)?$/.test(t), JSON.stringify(t));
    const tag = toolchainTag(t);
    assert.equal(tag.tag, releaseNumberOf(t) ? `v${t}` : t, JSON.stringify(t));
    assert.equal(tag.ok, tag.tag !== "stable" && tag.tag !== "nightly" && tag.tag !== "beta", JSON.stringify(t));
  }
});

test("toolchainParts holds its contract in Node, and parseToolchain reads every toolchain as the code it replaced read it", () => {
  const pieces = ["", "leanprover", "lean4", "/", ":", "v4.34.0", "4.34.0", "4.20.0-rc2", "stable", "nightly", "beta", "..", ".h", "a b", "😀", "\uD83D", "é", " ", "\u00A0", "\u2028", "\uFEFF", "\t"];
  const texts = new Set<string>(["leanprover/lean4:v4.34.0", "leanprover/lean4:4.34.0", "myfork/lean4:v4.34.0", "a/b/c:v1", "lean4:v1", "a/b:x:y", "leanprover/lean4-nightly:nightly-2026-11-01", " leanprover/lean4:v4.34.0\n"]);
  for (const a of pieces) for (const b of pieces) for (const c of pieces) texts.add(a + b + c);
  for (const text of texts) {
    const parts = toolchainParts(text);
    const colon = text.indexOf(":");
    if (colon < 0) assert.deepEqual(parts, { ok: true, owner: "leanprover", name: "lean4", version: text }, JSON.stringify(text));
    else {
      const repository = text.slice(0, colon);
      assert.equal(parts.version, text.slice(colon + 1), JSON.stringify(text));
      assert.equal(parts.ok, repository.split("/").length === 2, JSON.stringify(text));
      if (parts.ok) assert.ok(`${parts.owner}/${parts.name}` === repository && !parts.owner.includes("/") && !parts.name.includes("/"), JSON.stringify(text));
    }
    if (!parts.ok) assert.ok(parts.owner === "" && parts.name === "", JSON.stringify(text));
    assert.deepEqual(parseToolchain(text), parseToolchainBefore(text), JSON.stringify(text));
  }
});

test("a long run of digits reads in a loop, as the regular expression did, with no stack to run out of", () => {
  const run = (n: number, digit = "7") => digit.repeat(n);
  for (const text of [run(50_000, "0"), `1.2.${run(50_000)}`, `1.2.3-rc${run(50_000)}`, `${run(50_000)}.${run(50_000)}.${run(50_000)}`, `leanprover/lean4:${run(50_000, "9")}`, `leanprover/lean4:${run(200_000)}.0.0`, `${run(200_000)}x`]) {
    assert.deepEqual(parseToolchain(text), parseToolchainBefore(text), `${text.length} characters`);
    const version = text.slice(text.indexOf(":") + 1);
    assert.equal(releaseNumberOf(version), /^\d+\.\d+\.\d+(?:-rc\d+)?$/.test(version), `${version.length} characters`);
  }
  assert.equal(digitsEndOf(run(200_000), 0), 200_000);
});
