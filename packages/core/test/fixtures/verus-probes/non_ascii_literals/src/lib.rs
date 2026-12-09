use vstd::prelude::*;

verus! {
pub fn café(x: u32) -> (r: u32)
    requires x < 100,
    ensures r == x + 1,
{
    x + 1
}

pub fn accent() -> (r: u32)
    ensures r == 233,
{
    'é' as u32
}
} // verus!
