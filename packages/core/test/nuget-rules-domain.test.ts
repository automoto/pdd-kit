import assert from "node:assert/strict";
import { test } from "node:test";

import { copyAllowed, hasKey, packageAccepted } from "../src/backends/pulse-csharp/nuget-rules.ts";

// The NuGet rules' proof reads a string as Lean's, a list of Unicode characters, which holds every well-formed string,
// astral characters included, and no lone surrogate. These check the contracts in Node on texts the proof can't hold
// (lone and reversed surrogates) beside astral characters, a key one character longer than another, and the empty text,
// and they run nuget.mjs's earlier inline decision beside the rule on generated restores.

const texts = ["", "a/1", "a/10", "A/1", "😀/1", "\uD83D/1", "\uDE00\uD83D/1", "e\u0301/1", "f5a5", "f5a5 "];

/** The contract of copyAllowed, as it reads in JavaScript. */
function contract(pinKeys: string[], pinShas: string[], restoredKeys: string[], read: boolean[], found: string[], licensed: boolean[]): boolean {
  const accepted = restoredKeys.every((name, m) => licensed[m] && read[m] && pinKeys.some((pin, p) => pin === name && pinShas[p] === found[m]));
  return accepted && pinKeys.every(pin => restoredKeys.includes(pin));
}

/** nuget.mjs's decision before the rule: refused when a problem was found, with the pins read into a Map. It had no license check. */
function earlier(pins: { key: string; sha256: string }[], restored: { key: string; read: boolean; sha256: string }[]): boolean {
  const pinned = new Map(pins.map(pin => [pin.key, pin]));
  const problems: string[] = [
    ...restored.filter(pkg => !pinned.has(pkg.key)).map(pkg => pkg.key),
    ...[...pinned.keys()].filter(name => !restored.some(pkg => pkg.key === name)),
  ];
  for (const pkg of restored) {
    if (!pkg.read) { problems.push(pkg.key); continue; }
    const pin = pinned.get(pkg.key);
    if (pin && pin.sha256 !== pkg.sha256) problems.push(pkg.key);
  }
  return problems.length === 0;
}

test("hasKey and packageAccepted keep their contracts in Node on edge texts, lone surrogates included", () => {
  for (const key of texts) {
    for (const other of texts) {
      assert.equal(hasKey([other, "z/9"], key), other === key || key === "z/9", JSON.stringify([other, key]));
      for (const read of [true, false]) for (const licensed of [true, false]) {
        assert.equal(packageAccepted([other, "z/9"], [key, "zz"], key, read, key, licensed), licensed && read && other === key, JSON.stringify([other, key, read, licensed]));
      }
    }
  }
  assert.equal(hasKey([], ""), false);
});

/** Restores from a fixed seed: unique pin keys as palcsPackages has, a restore that is the pins in any order or differs by one package, and every kind of fault. */
function* restores(count: number) {
  let seed = 0x6e75;
  const next = (bound: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 16) % bound;
  };
  const names = ["a/1", "a/10", "b/2", "😀/1", "\uD83D/1", "c/3", ""];
  const shas = ["aa", "bb", "", "😀", "\uDE00"];
  for (let n = 0; n < count; n++) {
    const pinKeys = names.filter(() => next(2) === 0);
    const pins = pinKeys.map(key => ({ key, sha256: shas[next(shas.length)]! }));
    const restored = pins.filter(() => next(6) !== 0).map(pin => ({ key: pin.key, read: next(8) !== 0, sha256: next(6) === 0 ? shas[next(shas.length)]! : pin.sha256, licensed: next(8) !== 0 }));
    if (next(5) === 0) {
      const extra = names[next(names.length)]!;
      if (!restored.some(pkg => pkg.key === extra)) restored.push({ key: extra, read: next(4) !== 0, sha256: shas[next(shas.length)]!, licensed: next(4) !== 0 });
    }
    for (let i = restored.length - 1; i > 0; i--) {
      const j = next(i + 1);
      [restored[i], restored[j]] = [restored[j]!, restored[i]!];
    }
    yield { pins, restored };
  }
}

test("the rule gives every generated restore the earlier decision, refusing besides only a package with no license", () => {
  let allowed = 0;
  let refused = 0;
  let unlicensed = 0;
  for (const { pins, restored } of restores(100_000)) {
    const args = [pins.map(pin => pin.key), pins.map(pin => pin.sha256), restored.map(pkg => pkg.key), restored.map(pkg => pkg.read), restored.map(pkg => pkg.sha256), restored.map(pkg => pkg.licensed)] as const;
    const got = copyAllowed(...args);
    assert.equal(got, contract(...args), JSON.stringify({ pins, restored }));
    const before = earlier(pins, restored);
    assert.equal(got, before && restored.every(pkg => pkg.licensed), JSON.stringify({ pins, restored }));
    if (got) allowed++;
    else refused++;
    if (before && !got) unlicensed++;
  }
  assert.ok(allowed > 5_000 && refused > 5_000 && unlicensed > 1_000, `${allowed} allowed, ${refused} refused, ${unlicensed} refused for a license alone`);
});
