// Another crate with an item at donor::T: a type alias of a type whose get returns 0.
use vstd::prelude::*;

verus! {
pub struct Zero;
impl Zero { pub fn get() -> (r: u64) ensures r == 0 { 0 } }
pub mod donor { pub type T = super::Zero; }
} // verus!
