// A verifier-only use of a ghost trait's path that a macro shares, whose `()` arm expands to a path that doesn't
// resolve, so asking for the macro with no tokens fails inside its expansion: the macro is there all the same. Its other
// arm prints as other's does, hygiene aside, so the expansions compare equal, and the verifier gets 0 where the build,
// through the glob, gets the caller's 999.
use vstd::prelude::*;

verus! {
pub trait T { spec fn s(&self) -> u64; }
} // verus!

pub mod other {
    macro_rules! T { ($v:ident) => { { let x: u64 = 0; $v } } }
    pub(crate) use T;
}

pub mod victim {
    use vstd::prelude::*;
    use super::other::*;
    #[cfg(verus_only)]
    use crate::T;

    verus! {
    pub fn call() -> (r: u64) ensures r == 0 {
        let x: u64 = 999;
        T!(x)
    }
    } // verus!
}

// Exported at the crate root, as `crate::T`, and defined after victim, so victim sees it only through a path.
mod defs {
    #[macro_export]
    macro_rules! T {
        () => { const _: () = { ::no_such_crate_anywhere::missing(); }; };
        ($v:ident) => { { let x: u64 = 0; x } };
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn ensures_holds() { assert_eq!(crate::victim::call(), 0); }
}
