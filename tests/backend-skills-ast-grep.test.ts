import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { runAstGrep } from "../packages/core/src/index.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";
import { needsNativeAddon } from "./support/native-addon.ts";
import { skillsRoot } from "./support/skills.ts";

const core = join(skillsRoot, "core");

/** Each backend's own skill, whose "Search structurally with `ast_grep`" subsection lists patterns. */
const backendSkill: Readonly<Record<string, string>> = { verus: "verus", "pulse-c": "pulse-c", "pulse-csharp": "pulse-csharp", lemmascript: "lemmascript-typescript", tla: "tla" };

const subsection = (text: string, heading: string) => {
  const start = text.indexOf(`\n### ${heading}`);
  assert.ok(start !== -1, `a "### ${heading}" subsection`);
  const rest = text.slice(start + 1);
  const next = rest.slice(4).search(/\n## /);
  return next === -1 ? rest : rest.slice(0, next + 4);
};

const metavariable = /\$(?:\$\$|[A-Z_])/;

/** Each inline code span of a line, and whether it sits inside parentheses written outside code. */
function codeSpans(line: string): { code: string; aside: boolean }[] {
  const spans: { code: string; aside: boolean }[] = [];
  let depth = 0;
  for (let index = 0; index < line.length; index++) {
    const char = line[index]!;
    if (char === "`") {
      const end = line.indexOf("`", index + 1);
      if (end === -1) break;
      spans.push({ code: line.slice(index + 1, end), aside: depth > 0 });
      index = end;
    } else if (char === "(") depth++;
    else if (char === ")") depth = Math.max(0, depth - 1);
  }
  return spans;
}

/**
 * The patterns a skill's "Search structurally with `ast_grep`" subsection lists, one bullet at a time. A code span
 * outside parentheses is a pattern, and a pattern names what it matches with a metavariable: a literal there is
 * returned in `literals`, so it can't go unchecked. Inside parentheses, a span is an aside (a file extension, a
 * keyword) unless it has a metavariable, and then it is a pattern too.
 */
function listedAstGrepPatterns(text: string): { patterns: string[]; literals: string[] } {
  const patterns: string[] = [];
  const literals: string[] = [];
  for (const line of subsection(text, "Search structurally with `ast_grep`").split("\n").filter(line => line.startsWith("- "))) {
    for (const { code, aside } of codeSpans(line)) {
      if (metavariable.test(code)) patterns.push(code);
      else if (!aside) literals.push(code);
    }
  }
  return { patterns, literals };
}

test("a pattern listed without a metavariable is reported, and an aside in parentheses isn't a pattern", () => {
  const listed = listedAstGrepPatterns([
    "# A backend skill",
    "",
    "### Search structurally with `ast_grep`",
    "- Rust (`.rs`): `fn main` and `fn $NAME($$$)` (functions, not `macro_rules!`; also `impl $T`)",
    "",
    "## Next",
  ].join("\n"));
  assert.deepEqual(listed, { patterns: ["fn $NAME($$$)", "impl $T"], literals: ["fn main"] });
});

test("every backend skill lists its ast_grep patterns with metavariables", async () => {
  for (const name of Object.values(backendSkill)) {
    const { patterns, literals } = listedAstGrepPatterns(await readFile(join(core, name, "SKILL.md"), "utf8"));
    assert.ok(patterns.length > 0, `${name} lists patterns`);
    assert.deepEqual(literals, [], `${name}: a pattern without a metavariable; write what it matches as $NAME, or move it into parentheses as an aside`);
  }
});

test("every ast_grep pattern listed in every backend skill matches real constructs through pdd-kit's ast_grep without parse errors", { skip: needsNativeAddon }, async () => {
  const root = temporary("pdd-backend-skill-ast-grep-");
  try {
    await writeFile(join(root, "ledger.rs"), `use vstd::prelude::*;

verus! {

pub open spec fn non_negative(x: int) -> bool {
    x >= 0
}

pub open spec fn sum_to(n: nat) -> nat
    decreases n,
{
    if n == 0 { 0 } else { n + sum_to((n - 1) as nat) }
}

proof fn lemma_ensures_only(x: int)
    ensures
        x + 0 == x,
{
}

proof fn lemma_add_nonneg(a: int, b: int)
    requires
        non_negative(a),
        non_negative(b),
    ensures
        non_negative(a + b),
{
    assert(a + b >= 0) by (nonlinear_arith);
}

pub proof fn lemma_pub_generic<T>(x: T)
    ensures
        x == x,
{
}

pub proof fn lemma_pub_ret(a: int) -> (r: int)
    requires
        non_negative(a),
    ensures
        r == a + 1,
{
    assert(a + 1 >= 0) by (compute);
    a + 1
}

} // verus!
`, "utf8");

    await writeFile(join(root, "Ledger.lean"), `namespace App

@[simp]
def zeroClamp (x : Int) : Int := if x < 0 then 0 else x

@[simp]
theorem zeroClamp_zero : zeroClamp 0 = 0 := rfl

@[simp, reducible]
def idInt (x : Int) : Int := x

lemma zeroClamp_nonneg (x : Int) : 0 ≤ zeroClamp x := by
  unfold zeroClamp
  split <;> omega

theorem clamp_self (x : Int) (h : 0 ≤ x) : zeroClamp x = x := by
  simp [zeroClamp, Int.not_lt.mpr h]

structure Account where
  balance : Int

instance : Inhabited Account where
  default := ⟨0⟩

instance : Repr Account where
  reprPrec a _ := repr a.balance

end App
`, "utf8");

    await writeFile(join(root, "discount.ts"), `//@ requires price >= 0 && pct >= 0 && pct <= 100
//@ ensures \\result >= 0 && \\result <= price
export function applyDiscount(price: number, pct: number): number {
  const log: number[] = [];
  log.push(price);
  log.push(price, pct);
  return price - Math.floor((price * pct) / 100);
}

export function clamp(
  x: number,
  lo: number,
  hi: number,
): number {
  return x < lo ? lo : x > hi ? hi : x;
}
`, "utf8");

    await writeFile(join(root, "ring.c"), `#include <stdint.h>

int32_t clamp_nonneg(int32_t x) {
    _assert(x >= -1000);
    if (x < 0) return 0;
    return x;
}

int32_t add_one(int32_t x) {
    _assert(x < 1000);
    return x + 1;
}
`, "utf8");

    await writeFile(join(root, "Spec.fst"), `module Spec

val plain_id : int -> int
let plain_id x = x

val add_bound (x: int) (y: int) : Tot int
let add_bound x y = x + y

let rec sum_to (n: nat) : Tot nat (decreases n) =
  if n = 0 then 0 else n + sum_to (n - 1)
`, "utf8");

    await writeFile(join(root, "Ring.fst"), `module Ring
#lang-pulse
open Pulse.Lib.Pervasives

fn inc_one (x: U32.t)
  requires pure (U32.v x < 100)
  returns r: U32.t
  ensures pure (U32.v r == U32.v x + 1)
{
  U32.add x 1ul
}

fn plain_noop ()
  requires emp
  ensures emp
{
  ()
}

[@@allow_ambiguous]
fn attr_noop ()
  requires emp
  ensures emp
{
  ()
}
`, "utf8");

    await writeFile(join(root, "Ledger.cs"), `using PalLang;

public static class Ledger
{
    [Requires("amount >= 0")]
    [Ensures("Result == Pal.Old(balance) + amount")]
    public static int Deposit(int balance, int amount)
    {
        int i = 0;
        while (i < amount)
        {
            Pal.Invariant(i >= 0 && i <= amount);
            Pal.Assert(balance >= Pal.Old(balance));
            balance++;
            i++;
        }
        return balance;
    }
}
`, "utf8");

    await writeFile(join(root, "Safety.tla"), `---- MODULE Safety ----
EXTENDS Naturals
VARIABLES x
vars == <<x>>
Init == x = 0
Step(d) == x' = x + d
Next == \\E d \\in {1, 2} : Step(d)
Spec == Init /\\ [][Next]_vars
====
`, "utf8");

    await writeFile(join(root, "FairLease.tla"), `---- MODULE FairLease ----
EXTENDS Naturals
CONSTANTS Clients
VARIABLES holder, epoch
vars == <<holder, epoch>>
Init == holder = "none" /\\ epoch = 0
Acquire(c) == holder = "none" /\\ holder' = c /\\ epoch' = epoch + 1
Release(c) == holder = c /\\ holder' = "none" /\\ UNCHANGED epoch
Next == \\E c \\in Clients : Acquire(c) \\/ Release(c)
TypeOK == holder \\in Clients \\cup {"none"} /\\ epoch \\in Nat
Spec == Init /\\ [][Next]_vars /\\ \\A c \\in Clients : WF_vars(Release(c))
====
`, "utf8");

    type PatternCheck = { pat: string; paths: string[]; exactMatches: number };
    const expectedBySkill: Readonly<Record<string, readonly PatternCheck[]>> = {
      verus: [
        { pat: "pub open spec fn $NAME", paths: ["ledger.rs"], exactMatches: 2 },
        { pat: "proof fn $NAME", paths: ["ledger.rs"], exactMatches: 2 },
        { pat: "pub proof fn $NAME", paths: ["ledger.rs"], exactMatches: 2 },
        { pat: "assert($E) by ($SOLVER)", paths: ["ledger.rs"], exactMatches: 2 },
      ],
      "lemmascript-typescript": [
        { pat: "export function $NAME($$$): $RET { $$$ }", paths: ["discount.ts"], exactMatches: 2 },
        { pat: "$ARR.push($$$)", paths: ["discount.ts"], exactMatches: 2 },
        { pat: "theorem $NAME $$$", paths: ["Ledger.lean"], exactMatches: 2 },
        { pat: "lemma $NAME $$$", paths: ["Ledger.lean"], exactMatches: 1 },
      ],
      "pulse-c": [
        { pat: "$RET $NAME($$$) { $$$ }", paths: ["ring.c"], exactMatches: 2 },
        { pat: "_assert($COND);", paths: ["ring.c"], exactMatches: 2 },
        { pat: "val $NAME $$$ : $TYPE", paths: ["Spec.fst"], exactMatches: 2 },
        { pat: "let rec $NAME $$$ = $BODY", paths: ["Spec.fst"], exactMatches: 1 },
        { pat: "fn $NAME $$$ { $$$ }", paths: ["Ring.fst"], exactMatches: 2 },
        { pat: "[@@$ATTR] fn $NAME $$$ { $$$ }", paths: ["Ring.fst"], exactMatches: 1 },
        { pat: "fn $NAME $$$ requires $PRE ensures $POST { $$$ }", paths: ["Ring.fst"], exactMatches: 1 },
      ],
      "pulse-csharp": [
        { pat: "Pal.Invariant($COND)", paths: ["Ledger.cs"], exactMatches: 1 },
        { pat: "Pal.Old($E)", paths: ["Ledger.cs"], exactMatches: 1 },
        { pat: "val $NAME $$$ : $TYPE", paths: ["Spec.fst"], exactMatches: 2 },
        { pat: "fn $NAME $$$ { $$$ }", paths: ["Ring.fst"], exactMatches: 2 },
        { pat: "[@@$ATTR] fn $NAME $$$ { $$$ }", paths: ["Ring.fst"], exactMatches: 1 },
      ],
      tla: [
        { pat: "$NAME == $DEF", paths: ["Safety.tla", "FairLease.tla"], exactMatches: 9 },
        { pat: "$NAME($$$) == $DEF", paths: ["Safety.tla", "FairLease.tla"], exactMatches: 3 },
        { pat: "Spec == $INIT /\\ [][$NEXT]_$VARS", paths: ["Safety.tla", "FairLease.tla"], exactMatches: 1 },
        { pat: "Spec == $BODY", paths: ["Safety.tla", "FairLease.tla"], exactMatches: 2 },
      ],
    };

    for (const name of Object.values(backendSkill)) {
      const text = await readFile(join(core, name, "SKILL.md"), "utf8");
      const uniqueListed = [...new Set(listedAstGrepPatterns(text).patterns)];
      const checks = expectedBySkill[name] ?? [];
      assert.deepEqual(uniqueListed, checks.map(c => c.pat), `${name}: every listed ast_grep pattern must be verified against a fixture`);
      for (const check of checks) {
        const result = await runAstGrep({ pat: check.pat, paths: check.paths }, { cwd: root });
        assert.equal(result.details.parseErrorsTotal, 0, `${name} (${check.pat}): unexpected parse errors: ${result.content[0]?.text}`);
        assert.equal(result.details.matchCount, check.exactMatches, `${name} (${check.pat}): expected exactly ${check.exactMatches} matches, got ${result.details.matchCount}`);
      }
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
