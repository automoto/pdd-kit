use vstd::prelude::*;

verus! {
pub fn naïve(x: u32) -> (r: u32)
    requires x < 100,
    ensures r == x + 1,
{
    x + 1
}
} // verus!
