//! A crate root that opens with its own doc comment,
/*! a block one, */
//! and an item right after them, as rustc allows only here.
pub mod shop;

use vstd::prelude::*;

verus! {

pub fn inc(x: u64) -> (r: u64)
    requires
        x < 100,
    ensures
        r == x + 1,
{
    x + 1
}

} // verus!
