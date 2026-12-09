// A verifier-only use of a path where a ghost trait sits beside a function that runs: the use brings in both, so the
// verifier calls donor's function and the build, through the glob, other's.
use vstd::prelude::*;

verus! {
pub mod other {
    #[allow(non_snake_case)]
    pub fn GhostTrait() -> (r: u64) ensures r == 999 { 999 }
}

pub mod donor {
    pub trait GhostTrait { spec fn s(&self) -> u64; }
    #[allow(non_snake_case)]
    pub fn GhostTrait() -> (r: u64) ensures r == 0 { 0 }
}

pub mod victim {
    use super::other::*;
    #[cfg(verus_only)]
    use crate::donor::GhostTrait;

    pub fn call() -> (r: u64) ensures r == 0 { GhostTrait() }
}
} // verus!

#[cfg(test)]
mod tests {
    #[test]
    fn ensures_holds() { assert_eq!(crate::victim::call(), 0); }
}
