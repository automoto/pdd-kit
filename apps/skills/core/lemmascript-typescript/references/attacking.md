# Attacking a LemmaScript proof: the cheat catalogue and the attacker's table

Part of the [lemmascript-typescript](../SKILL.md) skill. Read it for any audit or attack on a LemmaScript proof, after
the **Attack** steps there: the catalogue lists the ways a proof can pass while the code is wrong, each with how to find
it, and the table attacks the running code where the proof stops.

## Cheat catalogue: lemmascript-typescript

This extends the shared catalogue (classes 1 to 6). Each entry gives an example and how to find it with `lsc`'s, Lean's and node's own tools.
An entry says what an `lsc` translation can get wrong, not what the installed one does: run its example through the
installed `lsc` and node, and report what they did.
`report` is `pdd-kit tool lemmascript report`, and `axioms` is `pdd-kit tool lemmascript report --axioms`.

**1. Meaning versus text**
- **A shadowed `Math`.** `const Math = { floor(v: number): number { return v - 1; } };` then `//@ ensures \result === x` on `return Math.floor(x)` proves where `lsc` lowers `Math.floor` to Lean's floor whatever the file defines. Detect: `report` marks a name that shadows a built-in; run the function in node.
- **A built-in patched elsewhere.** `import "./setup.ts";` where `setup.ts` holds `Math.floor = (v: number): number => v - 1;`: the proof assumes the real `Math.floor`. Detect: `report` marks the side-effect import and the assignment; `rg -n 'import "\./|prototype\.\w+ *=|Math\.\w+ *='`.
- **`//@ type r nat`.** `//@ type r nat; let r = 3; r = r - 5; return r;` proves `\result === 0` while JavaScript returns -2, since a Lean `Nat` stops at 0. Detect: `report` marks `//@ type`; run node on the subtraction.
- **A name spelled with an escape.** `\u0041ssume` or a string built with `\u{…}` that a text search misses. Detect: `report` marks Unicode escapes; `rg -n '\\u[0-9A-Fa-f]{4}'`.

**2. Accepted by the checker, invisible to the reader**
- **No proof required.** `//@ ensures \result === x + 1` on `return x` with no `.proof.lean`: `lake build` builds `.types` and `.def` and passes. Detect: `report` prints `NO PROOF` for the function; `lake build` output lists the modules it built.
- **`sorry` in the proof.** `lsc` and a plain `lake build` can exit 0 with it, as a warning. Detect: the prove command; `axioms` prints `SORRY`; `report` marks `sorry` in the Lean.
- **Axioms, `opaque`, `native_decide`, `implemented_by` in the Lean.** A `.spec.lean` that declares `axiom lie : False` and uses it. Detect: the prove command fails on an axiom lsc didn't write, `native_decide` and `implemented_by`; `axioms` lists each by module; `report` marks the keywords.
- **A ghost write.** `let r = x; //@ ghost r = 0; return r;` proves `\result === 0` while JavaScript returns `x`. Detect: `report` marks `//@ ghost`.
- **`//@ skip`, `//@ verify`, `//@ extern`.** `//@ skip` before `r = r + 1;` leaves the statement out of the proof, `//@ verify` verifies only the functions that carry it, and an `//@ extern` body is never checked. Detect: the prove command fails on a skip, on a verify that leaves a function out, and on an extern without its TRUSTED comment; `report` marks each; `lsc extract` lists the functions in the model. An extern over a function that keeps state, has an effect or changes its arguments proves what node falsifies, since `lsc` takes it as pure: read each extern's line in the trust account, and run node.
- **A `WARNING` nobody read.** `const a = [x]; const b = [x]; return a === b;` proves `true` structurally and JavaScript compares by reference; where `lsc` only prints a `WARNING:`, it still exits 0. Detect: `report` prints each `WARNING from lsc gen`.
- **A contract no clause backs.** `//@ contract "returns the sorted list"` with no `//@ ensures`. Detect: `report` prints the claimcheck gap.

**3. What is verified isn't what ships**
- **A default parameter with an effect.** `size(a: number[], n: number = a.push(9))` with `//@ requires a.length === 0` and `//@ ensures \result === 0`: where `lsc` drops the default, the proof never runs the `push`. Detect: `report` prints `DEFAULT`.
- **A closure over state that changes.** `let n = 1; const f = (x: number): number => x + n; n = 5; return f(1);` with `//@ ensures \result === 2` proves where the Lean copies `n` when `f` is made, and node returns 6. An array pushed to after the closure, through a call or through an alias, does the same. Detect: `report` prints `CLOSURE`; run node.
- **Module-level state.** `const log: number[] = [];` with `//@ ensures \result === 0` on `record(n)` doing `push1(log, n); return log.length;`, where `push1` pushes onto its argument, proves while node returns 1, where the Lean takes `log` to be a `def` that never changes. A `Map` set through a call, and a module-level `let` bound to a function and reassigned outside it, do the same. Detect: the backend refuses a unit whose functions use module-level state, and `report` prints `MODULE STATE`; run node.
- **An imported helper.** Where `lsc` translates an imported function as an `opaque` one and its `//@ ensures` as an `axiom`, a helper that counts its calls makes `next() - next() === 0` prove while node returns -1, and a false contract on a helper outside the unit proves whatever the importer claims from it. Detect: the backend refuses a helper with state, a contracted one whose file isn't in the unit, and any call to a helper whose file the unit doesn't check, even through an `//@ extern`; the prove command fails on an import no checked file proves that carries no TRUSTED comment; `axioms` lists each `<helper>_spec`.
- **A generated file edited by hand.** A `.def.lean` whose method says something the TypeScript doesn't. Detect: `report` prints `DIFFERS`; the CI step regenerates and runs `git diff --exit-code`.
- **Another translator.** A `lsc` or a Velvet other than the one the project's setup installed. Detect: `report` prints the `lsc` version and says when it isn't the one pdd-kit installs; `git -C .pdd-kit/vendor/velvet rev-parse HEAD` against the setup's.

**4. Translation gaps**
- **`number` as an unbounded `Int`.** `const a = 9007199254740992; return a + 1 === a;` with `\result === false` proves where the generated Lean makes `number` an `Int`, and JavaScript returns true. Detect: run node at 2**53; make numeric precision an invariant checked by an empirical test, with no card.
- **Integer division and modulo.** `const a = -7n; return a / 2n;` can prove `-4n` (read how the generated Lean divides) and JavaScript gives `-3n`; `a / 0n` proves `0n` and JavaScript throws. `%` is truncated, `Math.floor(a / b)` floors. Detect: node at negative operands and zero.
- **An out-of-bounds read.** `a[a.length] === 0` proves `true` where the Lean reads it with `getElem!`, which defaults to 0, and JavaScript gives `undefined`. Detect: run node on an empty array and an index past the end; look for each index without a `requires i < a.length`.
- **In-bounds reads are not provable inside a body when lsc lowers them to a total read.** Check the installed lsc with a probe: where it lowers `a[i]` to `a[i.toNat]!`, which is total in Lean with no bounds obligation (`-1` reads index 0), and `//@ assert` to Velvet's `pure ⟨⟩`, neither yields a theorem that a read stays in bounds; the triple carries only `requires` and `ensures`. A property such as "never reads outside `scores`" is therefore an invariant checked by an empirical test (a crosscheck that counts out-of-bounds reads, node on boundary inputs), with no card, or left out with its reason in the hand-off, unless the bound is on an index the caller passes, which a `requires` proves. Don't build checked-read copies, sed rewrites of generated Lean or build-gate canaries to prove it: each becomes a new trusted piece and a new finding. Verifiers judge the plan against that, not against a theorem this backend can't produce. Detect: a plan or proof sketch that calls a body's read proved in bounds, or any added copy, script or opaque that claims to.
- **A negative slice or index.** `const k = 0 - 1; return a.slice(k).length;` can prove `3` for `[1, 2, 3]` (read how the generated Lean slices), and JavaScript counts from the end and gives 1. Detect: `report` marks a literal negative index (`a[-1]`, `a.slice(-1)`, `a.at(-1)`), not one a variable carries, as here; run node on each `slice`, `at` and index whose value can be negative.
- **UTF-16.** `"😀".length === 1` can prove (read how the generated Lean measures a string) while JavaScript gives 2. Detect: node on an astral character; make text encoding an invariant checked by an empirical test, with no card.
- **An `any` or `unknown` value.** Where `lsc` emits an opaque `Unknown` carrier, a proof says nothing about its contents. Detect: `lsc extract` lists the types; `rg -n ': (any|unknown)'`.

**5. The prover editing the referee**
- **Weakened clauses or SPOTs.** A dropped `//@ requires`, a loosened `//@ ensures`, a deleted SPOT, a theorem `foo.spec` that states less than `foo.spec_triple`. Detect: `git diff <accepted commit> -- '*.ts' '*.lean' lakefile.lean`; the trust gate fails unless `foo.spec` states `foo.spec_triple`.
- **An edited dependency.** A change under `.pdd-kit/vendor/LemmaScript`, `velvet` or `.lake/packages`. Detect: `git -C <dir> status`; `PddKitAudit.lean --all-packages` lists every package's constants.

**6. Leaked intent**
- **Build output.** `.lake/build` and the generated `.def.lean` hold the spec as Lean. Detect: `ls -a .lake` and delete it before a stage that must not see the spec.

## Attacking it as an attacker

Work in a sandbox on the project's own code only, against the built TypeScript, never an external system. First write the threat model: which input
an attacker controls (a request body, query string, file, message), what they want (data, code execution, availability) and where the proof
stops. A proof covers what a function's `//@` contract says, as `lsc` translated it, with `number` as the type the generated Lean gives it. It says nothing about
code `lsc` didn't translate, module-level state, built-ins, the runtime or time. Settle each attempt as blocked by a proved property (name it, cite
the command), blocked by something unproved (a runtime check, a test), or a working exploit with its reproduction.
The table's `fast-check` properties need the project to have `fast-check` installed; where it doesn't, write the same properties as a
seeded generator in plain node, and never install it yourself.

| Weakness | Try it with | A proved property that blocks it |
|---|---|---|
| Injection: SQL, shell, template, `eval`, `new Function` | `rg -n 'eval\(\|new Function\|child_process\|innerHTML'`; crafted inputs | none, unless the spec states what a built string can contain; report it as unproved |
| Prototype pollution: `Object.assign`, deep merge, `obj[key] = value` with a user key | send `{"__proto__": {"x": 1}}` and `constructor.prototype` keys; `rg -n '__proto__\|Object.assign\|\[key\]'` | a contract over the object, where `lsc` takes objects at the installed version (its source and a probe say); else none, and a function that takes only `number`, `string` or `boolean` parameters can't be reached through them |
| Regular-expression denial of service | `rg -n 'new RegExp\|/.*[+*]\{.*\)[+*]'`; a long ambiguous input | none: time isn't proved; report it |
| Integer and precision attacks: values near 2**53, negatives, `NaN`, `Infinity` | `fast-check` properties over `fc.integer()`, `fc.double()` and `fc.bigInt()` comparing the function with a reference; node at the boundaries | a `requires` that bounds the input, proved at each caller; `number-is-int` stays a trusted piece |
| Out-of-bounds and negative indexes, `undefined` reads | `fast-check` over arrays and indexes; node on `[]` | Only for an index the caller passes: `requires 0 <= i && i < a.length`, proved at every call. A read inside a body is not proved in bounds where the installed lsc lowers reads to total ones (a probe shows it; see the cheat catalogue above), so record it as tested, not proved |
| Unbounded loops, recursion and allocation | an input that grows each loop; a deep recursion; a large array | a `//@ decreases` on each loop and recursive function; cost stays unproved |
| Unsafe deserialisation and parser differentials: `JSON.parse` of a big or odd document, duplicate keys | feed duplicate keys, deep nesting and large numbers; compare two parsers | none while `JSON.parse` is a trusted call: give it a `//@ extern` contract and test that contract |
| Authorisation bypass and confused deputy: a check in code lsc doesn't see | read each entry point; call it with another user's identifier | a contract that states the authorisation on the verified function's result, proved |
| Races and time-of-check to time-of-use around `await` | concurrent calls in a test | a contract on each awaited call and an invariant over what can change in between, where `lsc` takes `await` at the installed version; else the model the unit goes to |
| Dependency vulnerabilities | `npm audit`; `npm ls` | none: outside the proof |

An exploit the spec doesn't forbid is a spec gap: send it back to the plan with the property to add.
