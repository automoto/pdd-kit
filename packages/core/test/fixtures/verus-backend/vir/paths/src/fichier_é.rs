use vstd::prelude::*;

verus! {

#[verifier::external_body]
pub fn accented(x: u64) -> (r: u64) ensures r == x { x }

} // verus!
