# Checking a `//@ contract` against its clauses

Part of the [lemmascript-typescript](../SKILL.md) skill. Read it when a function carries a `//@ contract`, when you
write one, or when a plan asks whether a proven spec says what its prose promises.

A proof shows the code meets its `//@ requires` and `//@ ensures`. It can't show those clauses mean what the person
wanted. A `//@ contract` line states that intent in plain English, and `lsc claimcheck` compares the two: a model turns
the clauses back into English without seeing the contract, and a second step compares that back-translation with the
contract. What it reports is evidence about intent, not a proof.

For example, the contract here promises more than the clauses do, since nothing bounds the result above:

```ts
//@ contract The discounted price is never negative and never more than the original price.
//@ requires price >= 0 && pct >= 0 && pct <= 100
//@ ensures \result >= 0
export function applyDiscount(price: number, pct: number): number {
  return price - Math.floor((price * pct) / 100);
}
```

## Run it

`lsc claimcheck <file.ts>` hands the file and every other argument to the `lemmascript-claimcheck` package, which sits
beside `lemmascript` in the `node_modules` folder `lsc` runs from: its `README.md` and `dist/cli.js` there are the
installed version's options. It reads the file through the `lsc extract` it finds on `PATH`, so make sure that `lsc` is
the one pdd-kit installed: `pdd-kit tool lemmascript report` says when it isn't.

1. List the claims without calling a model:

   ```bash
   lsc claimcheck src/discount.ts --claims-only
   ```

   It prints JSON with `claims`, one per function whose contract has clauses behind it, and `gaps`, one per contract
   with no `requires` or `ensures` at all. `pdd-kit tool lemmascript report` runs this step too.

2. Run the comparison. It needs a model, which you choose with the options its `README.md` lists: `ANTHROPIC_API_KEY`
   in the environment, or one of `--bedrock`, `--vertex` and `--claude-code`. `CLAIMCHECK_ARGS` holds options to use
   on every run.

   ```bash
   lsc claimcheck src/discount.ts --out .pdd-kit/claimcheck
   ```

   It writes `discount.guarantees.json` and `discount.guarantees.md` into the `--out` folder, or beside the source
   without it, and prints a summary such as `discount: 0 confirmed, 1 disputed, 0 gaps`. Keep the reports out of what
   ships unless the person asks to commit them.

## Read the report

Each function with a backed contract gets one entry in `guarantees`, with a `status`:

- **`confirmed`**: the back-translation says what the contract says. The contract is a checked promise.
- **`disputed`**: the clauses say less than the contract, or something else. The entry carries `weakeningType`, the
  `discrepancy`, and the `backTranslation`. Show the person the contract beside the back-translation and ask which is
  right. Unless they say otherwise, the contract is the intent: strengthen the clauses toward it and prove again. Never
  weaken or delete the contract to end a dispute without their agreement.
- **`unchecked`**: no verdict came back for the function. Run it again; an unchecked contract hasn't been vetted.

Each entry of `gaps` is a contract with no clause behind it. Write the `requires` and `ensures` that state it, or
remove the contract.

The summary counts `contracts` (backed contracts), `confirmed`, `disputed` and `gaps`, and has no count of unchecked
ones. A CI step that gates on the report reads the JSON and requires `summary.disputed === 0`, `summary.gaps === 0`,
and `summary.contracts === summary.confirmed + summary.disputed`, which fails while any contract is unchecked. A run
that finds disputes still ends with exit status 0, so the exit status alone is no gate.

A model's verdict can change between runs on the same input, and a confirmation narrows the gap between intent and
proof without closing it. Loop until only confirmations remain: prove, run `lsc claimcheck`, settle each dispute and
gap with the person, prove again after any clause changes, and run it again.
