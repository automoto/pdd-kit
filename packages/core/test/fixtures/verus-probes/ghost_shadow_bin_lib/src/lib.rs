// The library of a package whose binary has its name: `::ghost_shadow_bin_lib::donor::T` is this type alias, while in
// the binary `crate::donor::T` is a ghost trait at the same path text in Verus's log.
use vstd::prelude::*;

verus! {
pub struct Zero;
pub struct Bad;
impl Zero { pub fn get() -> (r: u64) ensures r == 0 { 0 } }
impl Bad { pub fn get() -> (r: u64) ensures r == 999 { 999 } }

pub mod donor {
    pub type T = super::Zero;
}

pub mod other {
    pub type T = super::Bad;
}
} // verus!
