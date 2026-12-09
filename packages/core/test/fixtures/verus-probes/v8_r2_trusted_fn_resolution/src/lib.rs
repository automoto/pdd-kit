use vstd::prelude::*;

verus! {

#[verus::trusted]
pub fn bump(r: &mut u64)
    requires *old(r) < 10,
    ensures *final(r) == *old(r) + 1,
{
    *r = *r + 1;
}

} // verus!
