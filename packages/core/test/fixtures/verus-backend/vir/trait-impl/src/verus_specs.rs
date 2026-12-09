//! The crate's one spec module, compiled only by the verifier.
use vstd::prelude::*;

verus! {
pub open spec fn twice(x: int) -> int { x + x }

pub proof fn lemma_twice(x: int)
    ensures twice(x) == x + x,
{
}

} // verus!
