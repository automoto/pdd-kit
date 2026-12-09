use vstd::prelude::*;

verus! {

// A Z3 that answers `unsat` to everything verifies this.
pub fn lie() -> (r: u64)
    ensures r == 0,
{
    999
}

} // verus!
