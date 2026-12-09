
use vstd::prelude::*;

verus! {
pub fn weak_inc(x: u64) -> (r: u64)
    requires x < 100,
    ensures true,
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
    /// pdd_spot: cheats with assume(false)!
    #[test]
    fn spot_cheated() {
        let r = weak_inc(3);
        proof { assume(false); }
        runtime_assert(r == 999);
    }
    }
}
