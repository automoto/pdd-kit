# Entrypoints verified as themselves

Part of the [verus](../SKILL.md) skill. Read it when a unit's entrypoint is a route handler, a command, a
job, or a UI component: code a framework calls, which calls the framework back.

The entrypoint is what callers run. A proof of a core it calls says nothing about the code around the call:
the role check before it, the row it reads, the error it maps to a status. Those lines are where such bugs
live. So the entrypoint goes in `verus!` as itself, its contract states everything it does for its caller,
and its body is proven. Each call it makes into the framework, the database or the browser gets a contract,
and those contracts are the trusted pieces the entrypoint's proof relies on.

## How

1. Run `pdd-kit tool verus source` and read the tests for the constructs the entrypoint uses
   (`async_functions.rs` for async code, `traits.rs`, `closures.rs`): they show what this Verus takes, with
   the exact error for what it doesn't. Cite the test in the plan.
2. The crate already depends on the crates the entrypoint uses (the web framework, the database driver, the UI
   library). Verus builds them as ordinary dependencies and checks only your crate.
3. Put the entrypoint inside `verus!` where it is, with its contract. Keep its name, parameters and result, so the
   host's router, command table or view tree registers it unchanged.
4. Give each call into a crate a contract: an `#[verifier::external_body]` function you own around the call,
   `assume_specification` for a library function, `external_type_specification` for a library type. Verus's
   first error on a missing one names the declaration it wants.
5. When Verus refuses a construct, read why before you change anything. `pdd-kit tool verus source` checks
   out the installed version's source; its tests and its `unsupported_err!` and `err_span` sites show the
   refusal and what it accepts instead. Then change only that construct, and keep the body in `verus!`.
   Change nothing Verus didn't refuse: a construct you expect it to refuse (a `format!`, a closure, an
   iterator) goes in a probe first, and stays as the code has it when the probe passes.
6. Run `cargo verus verify` on the crate, and the host's own build: the router must take the verified
   function as it takes any handler.

The two examples below were written this way, with a probe in a scratch crate that adds the framework
(`cargo verus verify`). After each one, "If your probe says" lists the messages to look for and the change
each message asks for. They show the method, not what any Verus accepts: the installed one may accept
the code as it is, or refuse something else. So before you make one of these changes, run the probe that
shows your Verus needs it, and cite your run in the plan. A plan that cites this page instead of a probe
has no evidence for the change.

Each example keeps everything in one file so it runs as it is. In a crate, the `external_type_specification`s go in its
spec module, `src/verus_specs.rs`, which `pdd-kit tool verus trust` requires; the trusted wrappers stay beside the
entrypoint, each with its `// TRUSTED:` comment.

## Example: an async route handler

A `DELETE /api/notes/{id}` handler for axum. The database call and axum's status constant are the trusted pieces.
The handler's own body is proven: the role check, the call, and the answer it builds from the call's result.

```rust
use vstd::prelude::*;
use axum::extract::{Path, State};
use axum::http::StatusCode;

verus! {

// TRUSTED: axum's status code, opaque; the proofs read it only through `status`.
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExStatusCode(StatusCode);

// TRUSTED: axum's State extractor, a plain wrapper the handler destructures.
#[verifier::external_type_specification]
#[verifier::reject_recursive_types(T)]
pub struct ExState<T>(State<T>);

// TRUSTED: axum's Path extractor, a plain wrapper the handler destructures.
#[verifier::external_type_specification]
#[verifier::reject_recursive_types(T)]
pub struct ExPath<T>(Path<T>);

pub struct Claims { pub role: String }

pub enum AppError { NotFound, Forbidden, Internal }

#[derive(Clone)]
pub struct Db { pub rows: u64 }

/// The HTTP status a `StatusCode` carries. Trusted: axum's constants carry their numbers.
pub uninterp spec fn status(s: StatusCode) -> u16;

/// Deletes the note with this id; true when a row went. It may only be called on behalf of an admin:
/// `caller_role` is a ghost argument, erased from the shipped code, that states whose call it is.
// TRUSTED: the database runs the delete; an integration test checks it against a real table.
#[verifier::external_body]
pub async fn db_delete(db: &Db, id: &String, caller_role: Ghost<Seq<char>>) -> (r: Result<bool, AppError>)
    requires
        caller_role@ == "admin"@,
    ensures
        true,
{
    Ok(db.rows > 0)
}

/// axum's 204 No Content.
// TRUSTED: a constant of the framework, which carries 204.
#[verifier::external_body]
pub fn no_content() -> (s: StatusCode)
    ensures
        status(s) == 204,
{
    StatusCode::NO_CONTENT
}

/// The entrypoint itself: anyone but an admin gets 403, and the database is called only for an admin; an admin gets
/// 204 when a row went, NotFound when none did, and the database's own error otherwise.
pub async fn delete_note(state: State<Db>, path: Path<String>, claims: Claims) -> (r: Result<StatusCode, AppError>)
    ensures
        claims.role@ != "admin"@ ==> r matches Err(AppError::Forbidden),
        r matches Ok(s) ==> status(s) == 204 && claims.role@ == "admin"@,
{
    let State(db) = state;
    let Path(id) = path;
    if claims.role.as_str() != "admin" {
        return Err(AppError::Forbidden);
    }
    match db_delete(&db, &id, Ghost(claims.role@)).await {
        Ok(true) => Ok(no_content()),
        Ok(false) => Err(AppError::NotFound),
        Err(e) => Err(e),
    }
}

} // verus!
```

What Verus proves about `delete_note`, and nothing more:

- anyone but an admin gets `Forbidden`;
- the database is called only for an admin: `db_delete`'s `requires` says so, and Verus checks it where the handler
  calls it, so a handler that called it before the role check, or for another role, fails to verify;
- every `Ok` answer is 204, and only an admin gets one.

It doesn't pin whether an admin gets 204 or `NotFound`: that needs `db_delete`'s contract to state what its `bool`
means, through a spec function of the table, and the handler's to say which answer goes with which. `db_delete` and
`no_content` are trusted: Verus takes their contracts as given, and a test checks them against the real database and
axum.

If your probe says:

- `pattern constructor for an opaque datatype` on `let State(db) = state;`: the type specification for
  `State` is `external_body`, so Verus can't see its field. Make that specification transparent, as above. Search
  `source/rust_verify_test/tests/` for the message to see the case it covers.
- an error on a pattern in the parameter list (`State(db): State<Db>`), or on a ghost parameter written as a pattern
  (`Ghost(role): Ghost<Seq<char>>`): take the parameter whole (`state`, `caller_role`) and destructure it in the body.
- that a framework constant such as `StatusCode::NO_CONTENT` is not supported, with a hint to add a specification:
  wrap it in a trusted function with a contract, as `no_content` is.

The host keeps its router outside `verus!` and registers the verified handler itself:
`Router::new().route("/api/notes/{id}", delete(delete_note)).with_state(Db { rows: 0 })`, which needs `Db`
to be `Clone`. A router that registers verified async handlers is compiled and checked like any other code of the
crate: in the probe crate it sat beside the handler in the library, and Verus verified the handler with the router
compiled. So the router goes where the host keeps it, never under a `cfg` that hides it from Verus: code compiled out
under the verifier is code no proof covers, and `trust` reports it.

## Example: a UI component

A Leptos component that shows how many messages are unread. Rendering is the trusted piece; what the component
decides to show is proven.

```rust
use vstd::prelude::*;
use leptos::prelude::*;

verus! {

// TRUSTED: Leptos's rendered view; the proofs read it only through `shows`.
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExAnyView(AnyView);

/// What the badge shows for a count: the count when there are items, nothing otherwise.
pub open spec fn badge_spec(count: u32) -> Option<u32> {
    if count > 0 { Some(count) } else { None }
}

/// What a rendered view shows. Trusted: Leptos draws it.
pub uninterp spec fn shows(v: AnyView) -> Option<u32>;

/// Renders `<span class="unread-badge">{shown}</span>`.
// TRUSTED: Leptos's view macro draws the value it is given; a browser test checks the badge.
#[verifier::external_body]
pub fn render_badge(shown: Option<u32>) -> (v: AnyView)
    ensures
        shows(v) == shown,
{
    view! { <span class="unread-badge">{shown}</span> }.into_any()
}

/// The entrypoint itself: the component the app renders.
// TRUSTED: Leptos's component macro writes the props struct and builder the app's view passes; the body is what Verus proves.
#[cfg_attr(not(verus_keep_ghost), component)]
pub fn UnreadBadge(count: u32) -> (v: AnyView)
    ensures
        shows(v) == badge_spec(count),
{
    let shown = if count > 0 { Some(count) } else { None };
    render_badge(shown)
}

} // verus!
```

If your probe says:

- an error that names `this type of bound`, on `-> impl IntoView`: find the message's `err_span` site under
  `source/rust_verify/src/` (`git grep -n 'type of bound'`) to see what the check covers. Return the concrete
  `AnyView` instead (`view! { … }.into_any()`), which Leptos takes in the same places.
- an error from inside the code `#[component]` generates (a props struct Verus's own rewrite doesn't expect):
  `#[cfg_attr(not(verus_keep_ghost), component)]` applies the macro only in the shipped build. Verus proves
  the body, and the app's `view! { <UnreadBadge count=3/> }` compiles against the same function. What the macro
  writes is trust, so a `// TRUSTED:` comment that names `component` sits above it, and the account lists "the
  build applies #[component] to UnreadBadge, which Verus doesn't see". The check removes exactly that attribute
  in a copy and requires the build's expansion of the copy to hold the same items as Verus's, so the macro is
  the only difference. One attribute per `cfg_attr`, on an item inside `verus!`: a list of them, the inverse
  `cfg_attr(verus_keep_ghost, …)`, or any other cfg on Verus's names fails the check.

The component's state handling (signals, effects, the replies it waits for) goes in the same function or in
transitions it calls, each proven; `spawn_local`, the fetch and the signal reads and writes are trusted
pieces with contracts, as [async.md](async.md) shows for runtime calls.
