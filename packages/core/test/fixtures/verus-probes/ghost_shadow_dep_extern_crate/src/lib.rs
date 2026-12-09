// A verifier-only use of `::foo::donor::T`, the path of a ghost trait of the library foo in Verus's log, while an
// `extern crate` at the crate root gives the name foo to dep_evil, whose donor::T is a type alias of Zero, and the
// manifest calls foo's library ghost_alias: the verifier calls Zero's get and the build, through the glob, Bad's.
extern crate dep_evil as foo;
use vstd::prelude::*;

verus! {
pub struct Bad;
impl Bad { pub fn get() -> (r: u64) ensures r == 999 { 999 } }
pub mod other { pub type T = super::Bad; }

/// Brings foo's ghost trait into Verus's log.
pub open spec fn pull_ghost<X: ::ghost_alias::donor::T>(x: &X) -> u64 { x.s() }

pub mod victim {
    use super::other::*;
    #[cfg(verus_only)]
    use ::foo::donor::T;

    pub fn call() -> (r: u64) ensures r == 0 { T::get() }
}
} // verus!

#[cfg(test)]
mod tests {
    #[test]
    fn ensures_holds() { assert_eq!(crate::victim::call(), 0); }
}
