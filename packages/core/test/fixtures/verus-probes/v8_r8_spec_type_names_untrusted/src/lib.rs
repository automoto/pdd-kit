#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

pub struct Inner(pub u64);

pub struct Handle(pub Inner);

verus! {

pub fn bump(r: &mut u64)
    requires *old(r) < 10,
    ensures *final(r) == *old(r) + 1,
{
    *r = *r + 1;
}

pub fn keep(h: Handle) -> (r: Handle) {
    h
}

} // verus!
