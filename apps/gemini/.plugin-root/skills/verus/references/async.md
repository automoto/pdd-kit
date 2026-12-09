# Async Rust in Verus

Part of the [verus](../SKILL.md) skill. Read it when the code you verify has `async fn`, `.await`, or calls
into tokio, futures, or another runtime.

Async code is wrapped and specified, not hoisted out of the proof. Verify an `async fn` in place when the
installed verifier accepts it, and give every runtime or library call it makes a written contract, a formal
spec annotation, so the verified code can `.await` it with a known promise. Never move an `.await` out
of verified code, or leave an async call unspecified, on the docs' word.

## Find out what the installed verifier accepts

What a formal language supports is checked against the installed tool: run it on a small probe, or read its source;
never docs, memory or a list ([how](../SKILL.md#find-out-what-verus-supports)). For async code, probe each shape the
code uses before deciding it can't be verified: an `async fn` with `requires` and `ensures`, an `.await` that relies
on the callee's `ensures`, `&mut` parameters, `.await` in a loop with `invariant` and `decreases`,
`#[verifier::external_body] async fn`, `external_fn_specification` on an `async fn`, an `async { ... }` block, an
async function in `spec` or `proof` mode. `verus --crate-type=lib --no-verify probe.rs` says whether Verus takes the
shape at all; a run without `--no-verify` says whether it verifies. In Verus's source,
`source/rust_verify_test/tests/async_functions.rs` holds the tests for these shapes and `source/vstd/future.rs` how an
awaited future's value is stated; read both at the version `verus --version` reports, since they change between
versions. `pdd-kit tool verus source` checks that version out and prints where they are. An async route handler or
UI component is verified the same way, as itself: [entrypoints.md](entrypoints.md) shows both.

A guide can list async functions, blocks or `await` as "Not supported" while the installed verifier verifies them: the
verifier wins, and you say so when you report it. Where the verifier refuses a shape, cite its
message, then make the smallest behavior-preserving change that stays verified, such as turning an
`async { ... }` block into a named `async fn` when the probe refuses the block.

## What a contract says about a future

An `ensures` on an `async fn` describes the value the future yields when it is awaited to completion.
Read how the installed vstd states that in `source/vstd/future.rs`. Where it has `awaited()`, the fact reads
`future.awaited() ==> future@ == 1`, so a future that is dropped or never polled
promises nothing: `assert(future@ == 1)` without the `awaited()` premise fails. That is cancellation, and
no contract covers it. Verus checks each `async fn` against its own contract. It does not prove that the
scheduler runs a task, that a timeout fires, that a channel delivers, or that anything finishes in time.

## Wrap what the proof can't see

Give each piece of runtime or library logic one declaration with a contract, even when nothing verified
calls it yet and the contract adds no proof power. Pick the shape by where the code lives:

- **Code you own, body not verified:** `#[verifier::external_body] async fn` with `requires` and
  `ensures`, where the function is. The body, usually a tokio call, is trusted; the contract is the assumption.
- **A function defined outside `verus!`, or in another module:** `#[verifier(external)]` on the function
  and an `#[verifier(external_fn_specification)]` async function that states its contract, as the test above does,
  in the crate's spec module, `src/verus_specs.rs`.
- **A library function the verified code calls directly:** `assume_specification[ path::to::f ]` with its
  signature and contract, in the spec module. If its future or another type is external, add
  `#[verifier::external_type_specification]` with `#[verifier::external_body]` for it there. The first error Verus
  gives you for the missing piece names the declaration that fixes it; read it.

Each of them carries a `// TRUSTED: <why>` comment directly above it: what it assumes and what checks it.

Keep `spawn`, `select!`, `join!`, timeouts, and channel plumbing inside such a wrapper, and state what the
wrapper returns, not how the runtime schedules it. Each wrapper is trusted code: the plan states its
contract as an assumed decision the developer can override, and a runtime test checks every clause (see [trusted-testing.md](trusted-testing.md)). For
async code that means tests of cancellation, contention, and ordering with barriers, channels, or a paused clock,
never a sleep that happens to work.

Inside trusted async wrappers, avoid runtime failure modes that Verus does not prove:
- Do not block an async worker thread with `std::thread::sleep`, synchronous I/O, or heavy CPU work; use async I/O, `tokio::time::sleep`, or `tokio::task::spawn_blocking`.
- Do not hold a `std::sync::MutexGuard` (or long-lived async lock) across `.await`; extract or clone what you need and drop the guard before awaiting.
- Check cancellation safety in `tokio::select!`, bound queues and timeouts, and handle `JoinError` rather than silently discarding `JoinHandle`s.

## Example

A wrapper for one runtime call, and a verified `async fn` that
awaits it in a loop:

```rust
use vstd::prelude::*;

verus! {

/// Waits `ms` milliseconds on the tokio runtime.
// TRUSTED: tokio's sleep returns after the delay; the proof assumes only that it returns.
#[verifier::external_body]
pub async fn pause(ms: u64)
    ensures
        true,
{
    tokio::time::sleep(std::time::Duration::from_millis(ms)).await;
}

/// Counts down to zero, waiting one tick between steps. Verified in place, `.await` and all.
pub async fn countdown(n: u32) -> (r: u32)
    ensures
        r == 0,
{
    let mut i = n;
    while i > 0
        invariant
            i <= n,
        decreases i,
    {
        pause(1).await;
        i = i - 1;
    }
    i
}

} // verus!
```

The same call, with the library functions themselves specified instead of wrapped. Before you specify a library type,
check whether the installed `vstd` already does (`git grep -n 'Duration' -- source/vstd` in the checkout
`pdd-kit tool verus source` makes): a second spec of a type vstd specifies is a duplicate. This example assumes vstd
specifies `Duration` and not tokio's `Sleep`. In a crate, the type specification and the two
`assume_specification`s go in its spec module, `src/verus_specs.rs`, and `trust` refuses them anywhere else; the examples
here keep one file each so they run as they are:

```rust
use vstd::prelude::*;
use std::time::Duration;
use tokio::time::Sleep;

verus! {

// TRUSTED: tokio's sleep future; the proofs only await it and read nothing from it.
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExSleep(Sleep);

// TRUSTED: std's constructor; no proof reads the duration it builds.
pub assume_specification[ Duration::from_millis ](ms: u64) -> Duration;

// TRUSTED: tokio's timer; the proofs assume only that its future can be awaited.
pub assume_specification[ tokio::time::sleep ](d: Duration) -> Sleep;

/// Waits one millisecond, verified around the specified library calls.
pub async fn tick() {
    tokio::time::sleep(Duration::from_millis(1)).await;
}

} // verus!
```

An `async fn` you wrote that Verus shouldn't check, given a contract through `external_fn_specification`. In a crate the
function stays where it is and the `external_fn_specification` goes in the spec module:

```rust
use vstd::prelude::*;

verus! {

#[verifier(external)]
async fn negate_bool(b: bool, x: u8) -> bool {
    !b
}

/// `negate_bool` flips its input.
// TRUSTED: negate_bool's body is outside the proof; a test checks that it flips both values.
#[verifier(external_fn_specification)]
async fn negate_bool_requires_ensures(b: bool, x: u8) -> (ret_b: bool)
    requires
        x != 0,
    ensures
        ret_b == !b,
{
    negate_bool(b, x).await
}

async fn caller() {
    let flipped = negate_bool(true, 1).await;
    assert(flipped == false);
}

} // verus!
```

In a `cargo verus` project, add the runtime crate to the verified package (`tokio = { version = "1", features = ["time"] }`
here) and keep `#[tokio::main]`, `#[tokio::test]`, and the host's own runtime setup outside `verus!`.
