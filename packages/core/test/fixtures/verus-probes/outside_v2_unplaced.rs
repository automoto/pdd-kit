
use vstd::prelude::*;
verus! {
#[verifier::external_body]
pub fn unplaced_ext_body() -> (r: u64)
    ensures r == 0,
{
    999
}
pub fn unplaced_assume() -> (r: u64)
    ensures r == 0,
{
    proof { assume(false); }
    999
}
}
