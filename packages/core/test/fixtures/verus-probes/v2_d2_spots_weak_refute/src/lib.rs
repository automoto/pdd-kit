
use vstd::prelude::*;

verus! {
pub fn weak_inc(x: u64) -> (r: u64)
    requires x < 100,
    ensures r >= x,
{
    x + 1
}
}

#[cfg(test)]
mod spots {
    use super::*;
    use vstd::prelude::*;
    use vstd::pervasive::runtime_assert;

    verus! {
    /// pdd_spot: result is at least 3.
    #[test]
    fn spot_ok() {
        let r = weak_inc(3);
        runtime_assert(r >= 3);
    }

    /// pdd_refute: trying to refute r >= 3 (should be rejected by proofTests as NOT REFUTED!).
    #[cfg(pdd_refute = "weak_allows_ge")]
    #[test]
    fn refute_weak() {
        let r = weak_inc(3);
        runtime_assert(r >= 3);
    }
    }
}
