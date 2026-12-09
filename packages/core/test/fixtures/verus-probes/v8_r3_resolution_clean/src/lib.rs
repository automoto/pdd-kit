use vstd::prelude::*;

verus! {

pub fn bump(r: &mut u64)
    requires *old(r) < 10,
    ensures *final(r) == *old(r) + 1,
{
    *r = *r + 1;
}

pub fn twice() -> (r: u64)
    ensures r == 2,
{
    let mut x: u64 = 0;
    bump(&mut x);
    bump(&mut x);
    x
}

} // verus!
