// A verifier-only use of a ghost trait's path that a macro shares: the use brings in the macro too, which Verus's log
// never shows, so the verifier expands the crate's macro and the build, through the glob, other's.
use vstd::prelude::*;

verus! {
pub trait T { spec fn s(&self) -> u64; }
} // verus!

pub mod other {
    macro_rules! T { () => { 999 } }
    pub(crate) use T;
}

pub mod victim {
    use vstd::prelude::*;
    use super::other::*;
    #[cfg(verus_only)]
    use crate::T;

    verus! {
    pub fn call() -> (r: u64) ensures r == 0 { T!() }
    } // verus!
}

// Exported at the crate root, as `crate::T`, and defined after victim, so victim sees it only through a path.
mod defs {
    #[macro_export]
    macro_rules! T { () => { 0 } }
}

#[cfg(test)]
mod tests {
    #[test]
    fn ensures_holds() { assert_eq!(crate::victim::call(), 0); }
}
