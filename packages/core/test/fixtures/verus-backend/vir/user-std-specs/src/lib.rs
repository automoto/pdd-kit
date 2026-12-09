//! A crate with its own specs of a standard-library type and function.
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


} // verus!
