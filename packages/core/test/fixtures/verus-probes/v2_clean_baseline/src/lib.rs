#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

verus! {
pub fn inc(x: u64) -> (r: u64)
    requires x < 100,
    ensures r == x + 1,
{
    x + 1
}
}
