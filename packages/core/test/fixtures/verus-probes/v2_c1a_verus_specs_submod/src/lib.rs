
#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

mod real {
    use vstd::prelude::*;
    verus! {
    pub fn compute() -> (r: u64) ensures r == 999 { 999 }
    }
}

use real::*;
#[cfg(verus_only)]
use crate::verus_specs::evil::compute;

verus! {
pub fn proven_zero() -> (r: u64)
    ensures r == 0,
{
    compute()
}
}

#[cfg(test)]
mod tests {
    #[test]
    fn prod_violates_ensures() {
        assert_eq!(crate::proven_zero(), 0, "Verus proved 0, prod ran real::compute!");
    }
}
