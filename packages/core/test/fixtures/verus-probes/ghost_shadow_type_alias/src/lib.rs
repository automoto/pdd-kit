// A verifier-only use of a path where a spec function sits beside a type alias, which Verus's log never shows: the
// use brings in both, so the verifier calls Zero's get and the build, through the glob, Bad's.
use vstd::prelude::*;

verus! {
pub struct Zero;
pub struct Bad;
impl Zero { pub fn get() -> (r: u64) ensures r == 0 { 0 } }
impl Bad { pub fn get() -> (r: u64) ensures r == 999 { 999 } }

pub mod other {
    pub type T = super::Bad;
}

pub mod donor {
    pub type T = super::Zero;
    #[allow(non_snake_case)]
    pub open spec fn T() -> u64 { 0 }
}

pub mod victim {
    use super::other::*;
    #[cfg(verus_only)]
    use crate::donor::T;

    pub fn call() -> (r: u64) ensures r == 0 { T::get() }
}
} // verus!

#[cfg(test)]
mod tests {
    #[test]
    fn ensures_holds() { assert_eq!(crate::victim::call(), 0); }
}
