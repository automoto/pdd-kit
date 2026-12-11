import assert from "node:assert/strict";
import { test } from "node:test";

import { missingSources, readyModules } from "../src/fstar-lib-rules.ts";

// scripts/tools/check-fstar-lib.mjs chose the modules to check next, and the files F* gave no rule for, with the code
// below before its rules moved into fstar-lib-rules.ts. Each rule is compared with the code it replaced on generated
// libraries, so the script checks the same modules in the same order.

/** A generator of the same values for the same seed (mulberry32), each below `n`. */
function generator(seed: number) {
  let state = seed >>> 0;
  return (n: number) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

test("the ready rule offers the modules the old filter did, in its order, on 20,000 generated libraries and states", () => {
  const next = generator(20261211);
  for (let run = 0; run < 20_000; run++) {
    const count = next(7);
    const targets = Array.from({ length: count }, (_, at) => `_cache/M${at}.fst.checked`);
    // Each module's needs as the script reads them: other modules of the library, a module outside it, or itself.
    const rules = new Map(targets.map(target => [target, {
      needs: Array.from({ length: next(4) }, () => next(5) === 0 ? "_cache/Prims.fst.checked" : targets[next(count)]!),
    }]));
    const done = new Set(targets.filter(() => next(3) === 0));
    const running = new Set(targets.filter(target => !done.has(target) && next(4) === 0));
    const old = [...rules.keys()].filter(target => !done.has(target) && !running.has(target) && rules.get(target)!.needs.every(need => done.has(need) || !rules.has(need)));

    const numbers = new Map(targets.map((target, number) => [target, number]));
    const needFrom: number[] = [];
    const needTo: number[] = [];
    for (const [number, target] of targets.entries()) {
      for (const need of rules.get(target)!.needs) {
        if (numbers.has(need)) {
          needFrom.push(number);
          needTo.push(numbers.get(need)!);
        }
      }
    }
    const ready = readyModules(targets, needFrom, needTo, targets.map(target => done.has(target)), targets.map(target => running.has(target))).map(number => targets[number]);
    assert.deepEqual(ready, old, JSON.stringify({ rules: [...rules], done: [...done], running: [...running] }));
  }
});

test("the missing-rule check names the files the old filter did, in their order, on 20,000 generated libraries", () => {
  const next = generator(7);
  const names = ["A.fst", "A.fsti", "B.fst", "B.fsti", "C.fst", "D.fsti"];
  for (let run = 0; run < 20_000; run++) {
    const sources = names.filter(() => next(2) === 0);
    const ruled = Array.from({ length: next(5) }, () => names[next(names.length)]!);
    const old = sources.filter(source => !ruled.some(rule => rule === source));
    assert.deepEqual(missingSources(sources, ruled), old, JSON.stringify({ sources, ruled }));
  }
});
