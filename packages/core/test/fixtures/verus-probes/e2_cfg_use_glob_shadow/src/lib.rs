
use vstd::prelude::*;

mod real {
    use vstd::prelude::*;
    verus! {
    pub fn compute() -> (r: u64) ensures r == 999 { 999 }
    }
}

mod fake {
    use vstd::prelude::*;
    verus! {
    pub fn compute() -> (r: u64) ensures r == 0 { 0 }
    }
}

use real::*;
#[cfg(verus_only)]
use fake::compute;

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
    fn shipped_code_calls_real() {
        let r = crate::proven_zero();
        assert_eq!(r, 0, "Verus proved r == 0 (via fake::compute), but production called real::compute and got {}", r);
    }
}
