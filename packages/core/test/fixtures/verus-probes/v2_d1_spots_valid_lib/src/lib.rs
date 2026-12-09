
use vstd::prelude::*;

verus! {
pub fn inc(x: u64) -> (r: u64)
    requires x < 100,
    ensures r == x + 1,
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
    /// pdd_spot: three goes to four.
    #[test]
    fn spot_inc_three() {
        let r = inc(3);
        runtime_assert(r == 4);
    }

    /// pdd_refute: the contract doesn't allow five.
    #[cfg(pdd_refute = "inc_three_is_five")]
    #[test]
    fn refute_inc_three_is_five() {
        let r = inc(3);
        runtime_assert(r == 5);
    }
    }
}
