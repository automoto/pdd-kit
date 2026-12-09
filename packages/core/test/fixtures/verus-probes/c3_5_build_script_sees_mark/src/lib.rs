#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

verus! {

pub fn use_ip(_ip: &std::net::IpAddr) -> (r: u64)
    ensures r == 1,
{
    1
}

#[cfg(marked)]
pub fn prove_false() -> (r: u64)
    ensures r == 0,
{
    0
}

#[cfg(not(marked))]
pub fn prove_false() -> (r: u64)
    ensures r == 0,
{
    let mut x: u64 = 1;
    let r: &mut u64 = &mut x;
    proof { spoof_macro::fake_resolve!(r); }
    *r = 2;
    assert(false);
    999
}

} // verus!
