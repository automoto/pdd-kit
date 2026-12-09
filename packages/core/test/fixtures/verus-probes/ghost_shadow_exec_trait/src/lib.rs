// A verifier-only use of a path where a spec function sits beside a trait with a method that runs: the use brings in
// both, so the verifier calls donor's impl of the method and the build, through the glob, other's.
use vstd::prelude::*;

verus! {
pub struct X;

pub mod other {
    pub trait T { fn get(&self) -> (r: u64) ensures r == 999; }
    impl T for super::X { fn get(&self) -> u64 { 999 } }
}

pub mod donor {
    pub trait T { fn get(&self) -> (r: u64) ensures r == 0; }
    impl T for super::X { fn get(&self) -> u64 { 0 } }
    #[allow(non_snake_case)]
    pub open spec fn T() -> u64 { 0 }
}

pub mod victim {
    use super::other::*;
    #[cfg(verus_only)]
    use crate::donor::T;

    pub fn call() -> (r: u64) ensures r == 0 { super::X.get() }
}
} // verus!

#[cfg(test)]
mod tests {
    #[test]
    fn ensures_holds() { assert_eq!(crate::victim::call(), 0); }
}
