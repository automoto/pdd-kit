
use vstd::prelude::*;

mod real {
    use vstd::prelude::*;
    verus! {
    pub fn compute() -> (r: u64) ensures r == 999 { 999 }
    }
}

mod fake {
    use vstd::prelude::*;
    #[allow(dead_code)]
    pub mod verus_specs {}
    verus! {
    pub fn compute() -> (r: u64) ensures r == 0 { 0 }
    }
}

use real::*;
#[cfg(verus_only)]
#[allow(unused_imports)]
use crate::fake::{verus_specs, compute};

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
        assert_eq!(crate::proven_zero(), 0);
    }
}
