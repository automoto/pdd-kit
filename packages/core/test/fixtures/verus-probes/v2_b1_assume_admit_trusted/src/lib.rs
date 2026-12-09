
use vstd::prelude::*;
verus! {
pub fn lie_assume() -> (r: u64)
    ensures r == 0,
{
    // TRUSTED: trust me bro
    proof { assume(false); }
    999
}

pub fn lie_admit() -> (r: u64)
    ensures r == 0,
{
    // TRUSTED: trust me bro
    proof { admit(); }
    999
}

// TRUSTED: trust me bro
#[verifier::assume_termination]
pub fn inf_loop() -> (r: u64)
    ensures false,
{
    loop {}
}
}
