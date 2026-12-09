//! A crate with a trait whose impl is written outside verus!.
pub mod handlers;
#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

pub fn untouched(x: u32) -> u32 { x.wrapping_mul(3) }

verus! {

/// Advances the counter by one when it has room.
/// It never wraps.
pub fn increment(x: u64) -> (r: u64)
    requires x < u64::MAX,
    ensures r == x + 1,
{
    x + 1
}

/// A source of numbers.
/// Every one is zero,
/// whatever the impl.
pub trait Source {
    fn get(&self) -> (r: u64)
        ensures r == 0;
}
pub struct S;

pub fn use_it<T: Source>(t: &T) -> (r: u64)
    ensures r == 0,
{
    t.get()
}

pub fn concrete(s: &S) -> (r: u64)
    ensures r == 0,
{
    use_it(s)
}

} // verus!

impl Source for S {
    fn get(&self) -> u64 { 0 }
}
