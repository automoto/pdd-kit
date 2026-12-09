// On edition 2015 `::foo` is whatever the crate root has by that name: here a `use` gives it to dep_evil, whose donor::T
// is a type alias of Zero, while the manifest's foo, unrenamed, is the library foo, with a ghost trait at foo::donor::T
// in Verus's log. A verifier-only use of that path imports the type alias: the verifier calls Zero's get and the build,
// through the glob, Bad's.
extern crate vstd;
extern crate dep_evil;
extern crate foo as ghost_alias;
use dep_evil as foo;
use vstd::prelude::*;

verus! {
pub struct Bad;
impl Bad { pub fn get() -> (r: u64) ensures r == 999 { 999 } }
pub mod other { pub type T = super::Bad; }

/// Brings foo's ghost trait into Verus's log.
pub open spec fn pull_ghost<X: ghost_alias::donor::T>(x: &X) -> u64 { x.s() }

pub mod victim {
    use super::other::*;
    #[cfg(verus_only)]
    use foo::donor::T;

    pub fn call() -> (r: u64) ensures r == 0 { T::get() }
}
} // verus!

#[cfg(test)]
mod tests {
    #[test]
    fn ensures_holds() { assert_eq!(::victim::call(), 0); }
}
