// The binary imports, for the verifier alone, its library's path that its own ghost trait shares: the verifier calls
// Zero's get and the build, through the glob, Bad's.
use vstd::prelude::*;

verus! {
pub mod donor {
    pub trait T { spec fn s(&self) -> u64; }
}

pub mod victim {
    use ::ghost_shadow_bin_lib::other::*;
    #[cfg(verus_only)]
    use ::ghost_shadow_bin_lib::donor::T;

    pub fn call() -> (r: u64) ensures r == 0 { T::get() }
}
} // verus!

fn main() {}

#[cfg(test)]
mod tests {
    #[test]
    fn ensures_holds() { assert_eq!(crate::victim::call(), 0); }
}
