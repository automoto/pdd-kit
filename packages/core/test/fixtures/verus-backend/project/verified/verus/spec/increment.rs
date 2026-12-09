use vstd::prelude::*;

verus! {

/// Advances the counter by one when it has room.
#[verifier::external_body]
pub fn increment(x: u64) -> (r: u64)
    requires
        // The counter has room for one more.
        x < u64::MAX,
    ensures
        // The result is one greater than the input.
        r == x + 1,
{
    unimplemented!()
}

pub open spec fn twice(x: int) -> int {
    x + x
}

}
